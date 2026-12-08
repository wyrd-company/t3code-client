// ---
// relationships:
//   verifies: library
// ---
import { describe, expect, it } from "vite-plus/test";

import config from "../../test/fixtures/server-config.json" with { type: "json" };
import { httpRoutes } from "../http/registry.ts";
import { rpcMethods } from "../rpc/registry.ts";
import { ExecutionEnvironmentCapabilities, ExecutionEnvironmentDescriptor } from "./environment.ts";
import { KeybindingCommand, KeybindingCommandInput } from "./keybindings.ts";
import { OrchestrationV2Checkpoint } from "./orchestration/checkpoints.ts";
import { OrchestrationV2ContextHandoff } from "./orchestration/context.ts";
import { OrchestrationV2ThreadShell } from "./orchestration/shell.ts";
import { OrchestrationV2AppThread } from "./orchestration/thread.ts";
import { PreviewSessionSnapshot } from "./preview.ts";
import { ServerConfig, ServerObservability } from "./server.ts";
import { requiredScopesForSettingsUpdate } from "./settingsPatch.ts";
import { CloudSpeechError } from "./speech.ts";
import { TerminalSessionSnapshot } from "./terminal.ts";
import { UsageSummary } from "./usage.ts";
import { WorkflowRunDetail } from "./workflow.ts";

describe("existing operations on stock 0.1.15", () => {
  it("reads the advertised settings, thread search and browser trace support from config", () => {
    expect(ServerConfig.parse(config)).toMatchObject({
      environment: { capabilities: { environmentName: true, wsAckWindow: 4 } },
      settings: { environmentName: "" },
      threadFindServerSkills: true,
      observability: { browserTraceUpload: { gzip: true, sampleRoutineSpans: true } },
    });
  });

  it("validates an environment name patch and uses the existing settings grant", () => {
    const method = rpcMethods["server.updateSettings"];
    const input = method.payload.parse({ patch: { environmentName: " Sample " } });
    expect(input.patch.environmentName).toBe("Sample");
    expect(requiredScopesForSettingsUpdate(input)).toEqual(["settings:write"]);
    expect(method.payload.parse({ patch: { environmentName: "" } }).patch).toEqual({
      environmentName: "",
    });
    expect(method.payload.safeParse({ patch: { environmentName: "x".repeat(65) } }).success).toBe(
      false,
    );
    expect(method.success.parse({ environmentName: "Sample" }).environmentName).toBe("Sample");
    expect(method.success.parse({}).environmentName).toBeUndefined();
  });

  it("decodes the new keybinding as a known command", () => {
    const command = "composer.sendAndNextThread";
    expect(KeybindingCommand.parse(command)).toBe(command);
    expect(KeybindingCommandInput.parse(command)).toBe(command);
  });

  it("reads mounted volumes through the existing host resources RPC", () => {
    const method = rpcMethods["server.getHostResources"];
    const resources = {
      sampledAt: 1,
      cpuUtilization: null,
      cpuCount: 2,
      availableMemoryBytes: 32,
      totalMemoryBytes: 64,
    };
    const disks = [{ mount: "/sample mount", label: "Sample", freeBytes: 4, totalBytes: 8 }];
    expect(method.success.parse(resources).disks).toBeUndefined();
    expect(method.success.parse({ ...resources, disks }).disks).toEqual(disks);
    expect(
      method.success.safeParse({ ...resources, disks: [{ ...disks[0], freeBytes: -1 }] }).success,
    ).toBe(false);
  });

  it("accepts ElevenLabs on the existing cloud speech routes and settings patch", () => {
    const provider = "elevenlabs";
    const params = { provider };
    expect(
      httpRoutes["voice.setCloudKey"].input.parse({ params, body: { key: null } }).params,
    ).toEqual(params);
    expect(
      httpRoutes["voice.transcribeCloud"].input.parse({ params, body: new Uint8Array() }).params,
    ).toEqual(params);
    const keys = { openai: false, xai: false };
    const result = httpRoutes["voice.cloudKeys"].success;
    expect(result.parse(keys).elevenlabs).toBeUndefined();
    expect(result.parse({ ...keys, elevenlabs: true }).elevenlabs).toBe(true);
    expect(result.safeParse({ ...keys, elevenlabs: 1 }).success).toBe(false);
    const error = { _tag: "CloudSpeechError", provider, reason: "missing-key" };
    expect(CloudSpeechError.parse(error)).toEqual(error);
    const cloudSpeechCredentials = { elevenlabs: { provider: "sample", reference: "sample/key" } };
    const input = rpcMethods["server.updateSettings"].payload.parse({
      patch: { cloudSpeechCredentials },
    });
    expect(input.patch.cloudSpeechCredentials).toEqual(cloudSpeechCredentials);
    expect(requiredScopesForSettingsUpdate(input)).toEqual(["settings:write", "providers:manage"]);
  });

  const timestamp = "2030-01-01T00:00:00.000Z";
  const delivery = OrchestrationV2ContextHandoff.shape.delivery.unwrap();
  it.each([
    ["environment uptime", ExecutionEnvironmentDescriptor.shape.alwaysOn, false, "false"],
    ["environment naming", ExecutionEnvironmentCapabilities.shape.environmentName, true, 1],
    ["WebSocket Ack window", ExecutionEnvironmentCapabilities.shape.wsAckWindow, 4, 0],
    ["thread search catalog", ServerConfig.shape.threadFindServerSkills, true, 1],
    ["thread order", OrchestrationV2AppThread.shape.activeOrderAt, timestamp, 1],
    ["shell thread order", OrchestrationV2ThreadShell.shape.activeOrderAt, null, 1],
    ["shell running subagents", OrchestrationV2ThreadShell.shape.runningSubagentCount, 2, -1],
    ["conversation checkpoint", OrchestrationV2Checkpoint.shape.conversationOnly, true, false],
    ["handoff delivery run", delivery.shape.runId, "sample-run", 3],
    ["preview opener", PreviewSessionSnapshot.shape.openerTabId, "sample-tab", 3],
    ["terminal generation", TerminalSessionSnapshot.shape.sessionGeneration, "sample-gen", ""],
    ["terminal incremental history", TerminalSessionSnapshot.shape.incremental, true, 1],
    ["usage summary revision", UsageSummary.shape.revision, "sample-revision", ""],
    ["workflow children", WorkflowRunDetail.shape.children, [], [{}]],
    [
      "browser trace upload",
      ServerObservability.shape.browserTraceUpload,
      { gzip: true, sampleRoutineSpans: false },
      { gzip: true },
    ],
  ] as const)(
    "decodes %s and accepts its omission from older servers",
    (_name, field, value, invalid) => {
      expect(field.safeParse(undefined).success).toBe(true);
      expect(field.parse(value)).toEqual(value);
      expect(field.safeParse(invalid).success).toBe(false);
    },
  );
});
