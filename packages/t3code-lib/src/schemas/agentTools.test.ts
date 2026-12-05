import { expect, it } from "vite-plus/test";
import { makeAppThread, makeShellThread, rawEvent } from "../../test/support/threadFixtures.ts";
import { rpcMethods } from "../rpc/registry.ts";
import { decodeRpcErrorRecord } from "./rpcErrors.ts";
import { ServerSettings } from "./server.ts";
import { requiredScopesForSettingsUpdate } from "./settingsPatch.ts";
import { OrchestrationV2Command } from "./orchestration/commands.ts";
import { OrchestrationV2DomainEvent } from "./orchestration/events.ts";
import { OrchestrationV2ThreadShell } from "./orchestration/shell.ts";
import { OrchestrationV2AppThread } from "./orchestration/thread.ts";

const stdio = { type: "stdio", command: "sample", args: ["--test"], env: [{ name: "SAMPLE" }] };
const toolOverrides = { mcpServers: { sample: true }, skills: { example: false } };

it("validates effective tools and preserves their source and settings state", () => {
  const spec = rpcMethods["tools.list"];
  expect(spec.payload.parse({ threadId: "thread-1", projectId: "project-1" })).toMatchObject({
    threadId: "thread-1",
    projectId: "project-1",
  });
  const list = {
    mcpServers: [
      {
        name: "sample",
        summary: "sample --test",
        definedBy: "project",
        settingsEnabled: false,
        enabled: true,
      },
    ],
    skills: [
      {
        name: "example",
        description: "Sample skill",
        providers: ["codex"],
        settingsEnabled: true,
        enabled: false,
      },
    ],
  };
  expect(spec.success.parse(list)).toEqual(list);
  expect(
    spec.success.safeParse({ ...list, skills: [{ ...list.skills[0], enabled: "false" }] }).success,
  ).toBe(false);
  const failure = { _tag: "AgentToolsListError", message: "Sample inventory failure" };
  expect(decodeRpcErrorRecord(failure)).toEqual(failure);
});

it("decodes agent-configured MCP servers and older unsupported transports", () => {
  const spec = rpcMethods["tools.agentMcpServers"];
  expect(spec.payload.parse({})).toEqual({});
  const source = { agent: "Codex", driver: "codex", file: "~/.codex/config.toml", disabled: false };
  const data = { valuesToEnter: ["SAMPLE"], dropped: ["cwd"], sources: [source] };
  const servers = [
    { ...data, name: "Sample Agent Name", transport: stdio, icon: "data:image/png;base64,cG5n" },
    { ...data, name: "sample-legacy", unsupported: "sse" },
  ];
  expect(spec.success.parse({ servers })).toEqual({ servers });
  expect(
    spec.success.safeParse({ servers: [{ ...servers[0], transport: { type: "stdio" } }] }).success,
  ).toBe(false);
});

it("validates settings patches and applies the distinct MCP scopes", () => {
  const spec = rpcMethods["server.updateSettings"];
  const transport = {
    type: "http",
    url: "https://sample.invalid/mcp",
    headers: [
      {
        name: "X-Sample",
        sensitive: true,
        valueRedacted: true,
        storedAs: { server: "old", variable: "X-Sample" },
      },
    ],
    oauth: {
      clientId: "sample",
      issuer: "https://auth.invalid",
      tokenEndpoint: "https://auth.invalid/token",
      clientSecret: { sensitive: true },
    },
  };
  const settings = {
    mcpGatewayEnabled: true,
    mcpServers: { sample: { transport } },
    disabledSkills: ["sample-skill"],
    projectSettingsOverrides: {
      "project-1": {
        mcpServers: { sample: { enabled: false } },
        disabledSkills: { "sample-skill": false },
      },
    },
  };
  expect(ServerSettings.parse(settings)).toEqual(settings);
  const scopes = (patch: unknown) => requiredScopesForSettingsUpdate(spec.payload.parse({ patch }));
  expect(scopes({ mcpServers: { sample: { transport } } })).toEqual(["providers:manage"]);
  expect(scopes({ mcpServers: { sample: null } })).toEqual(["providers:manage"]);
  expect(scopes({ mcpGatewayEnabled: true, disabledSkills: ["sample-skill"] })).toEqual([
    "settings:write",
  ]);
  expect(scopes({ projectSettingsOverrides: settings.projectSettingsOverrides })).toEqual([
    "settings:write",
  ]);
  expect(
    scopes({
      projectSettingsOverrides: { "project-1": { mcpServers: { sample: { transport } } } },
    }),
  ).toEqual(["settings:write", "providers:manage"]);
  for (const mcpServers of [
    { "t3-code": { transport } },
    { sample: { transport: { ...transport, headers: [{ name: "X-Sample", sensitive: "yes" }] } } },
    { sample: { transport: { type: "stdio", command: "" } } },
  ]) {
    expect(spec.payload.safeParse({ patch: { mcpServers } }).success).toBe(false);
  }
});

it("types tool overrides on creation, changes, thread state and replay events", () => {
  const stamp = { threadId: "thread-1", commandId: "command-1" };
  const update = { ...stamp, type: "thread.tool-overrides.set", toolOverrides };
  expect(OrchestrationV2Command.parse(update)).toEqual(update);
  expect(
    OrchestrationV2Command.safeParse({ ...update, toolOverrides: { skills: { example: "off" } } })
      .success,
  ).toBe(false);
  expect(
    OrchestrationV2Command.parse({
      ...stamp,
      type: "thread.create",
      createdBy: "user",
      creationSource: "cli",
      projectId: "project-1",
      title: "Sample",
      modelSelection: { instanceId: "codex", model: "sample" },
      runtimeMode: "approval-required",
      interactionMode: "default",
      branch: null,
      worktreePath: null,
      toolOverrides,
    }),
  ).toMatchObject({ toolOverrides });
  const thread = makeAppThread({ toolOverrides });
  expect(OrchestrationV2AppThread.parse(thread)).toMatchObject({ toolOverrides });
  expect(OrchestrationV2ThreadShell.parse(makeShellThread({ toolOverrides }))).toMatchObject({
    toolOverrides,
  });
  expect(
    OrchestrationV2DomainEvent.parse(rawEvent(1, "thread.tool-overrides-updated", thread)),
  ).toMatchObject({
    type: "thread.tool-overrides-updated",
    payload: { toolOverrides },
  });
});
