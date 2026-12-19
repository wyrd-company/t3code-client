import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { FakeT3Server } from "../../test/support/fakeServer.ts";
import { homeWidgetId, projectId, providerInstanceId, schemas, threadId } from "../index.ts";
import { RpcConnection } from "../transport/rpcConnection.ts";
import { SocketTransport } from "../transport/socket.ts";
import { RpcClient } from "./client.ts";
import { rpcMethods, type RpcMethods } from "./registry.ts";

const at = "2026-01-02T03:04:05.000Z";
const project = projectId("project-1");
const widget = homeWidgetId("widget-1");
const host = "forge.invalid";
const repository = "sample/repository";
const value = (result: unknown) => () => ({ kind: "value" as const, value: result });

describe("stock 0.1.17 RPC wire", () => {
  let server: FakeT3Server;
  let connection: RpcConnection;
  let rpc: RpcClient<RpcMethods>;
  let scopes: readonly string[];

  beforeEach(async () => {
    scopes = ["orchestration:read"];
    server = await FakeT3Server.start();
    connection = new RpcConnection(new SocketTransport({ url: async () => server.wsUrl }));
    rpc = new RpcClient(connection, rpcMethods, { getScopes: () => scopes });
  });

  afterEach(async () => {
    await connection.close();
    await server.close();
  });

  function requests() {
    return server.lastConnection.received
      .filter((entry) => entry["_tag"] === "Request")
      .map(({ tag, payload }) => ({ tag, payload }));
  }

  it("subscribes to complete widget lists and sends absolute edits and deletion", async () => {
    const elements = [
      { type: "list", toggleable: true, items: [{ text: "Sample", done: false }] },
      { type: "row", items: [{ type: "gauge", label: "Progress", value: 0.5 }] },
      { type: "counter", label: "Total", value: 0 },
      { type: "button", label: "Run", action: { type: "runTask", scheduledTaskId: "task-1" } },
    ];
    const record = { id: widget, title: "Sample", elements, createdAt: at, updatedAt: at };
    server.handle("homeWidgets.subscribe", () => ({
      kind: "stream",
      chunks: [
        [{ widgets: [{ ...record, elements: [...elements, { type: "future" }] }] }],
        [{ widgets: [] }],
      ],
    }));
    server.handle("homeWidgets.applyEdits", value({ applied: 2, updatedAt: at }));
    server.handle("homeWidgets.delete", value({ id: widget }));

    const items = [];
    for await (const item of rpc.stream("homeWidgets.subscribe", {})) items.push(item);
    expect(items).toEqual([
      { kind: "item", value: { widgets: [record] } },
      { kind: "item", value: { widgets: [] } },
    ]);

    const edit = {
      id: widget,
      items: [{ element: 0, item: 0, text: "Sample", done: true }],
      counters: [{ element: 2, label: "Total", value: 1 }],
    };
    await expect(rpc.call("homeWidgets.applyEdits", edit)).rejects.toMatchObject({
      requiredScope: "orchestration:operate",
    });
    await expect(rpc.call("homeWidgets.delete", { id: widget })).rejects.toMatchObject({
      requiredScope: "orchestration:operate",
    });
    scopes = ["orchestration:operate"];
    await expect(rpc.call("homeWidgets.applyEdits", edit)).resolves.toEqual({
      applied: 2,
      updatedAt: at,
    });
    await expect(rpc.call("homeWidgets.delete", { id: widget })).resolves.toEqual({ id: widget });
    expect(requests()).toEqual([
      { tag: "homeWidgets.subscribe", payload: {} },
      { tag: "homeWidgets.applyEdits", payload: edit },
      { tag: "homeWidgets.delete", payload: { id: widget } },
    ]);
  });

  it("reads a batch of issue summaries and paged PR artifacts", async () => {
    const tracker = schemas.issues.IssueTrackerKind.parse("gitlab");
    const scope = { tracker, host, scope: repository };
    const summary = {
      ...scope,
      key: "7",
      displayKey: "#7",
      title: "Sample issue",
      url: "https://forge.invalid/sample/repository/issues/7",
      author: null,
      state: { category: "open", name: "Open" },
      createdAt: at,
      updatedAt: at,
      closedAt: null,
      assignees: [],
      labels: [],
      commentCount: 0,
    };
    const artifact = {
      number: 4,
      name: "Sample",
      author: null,
      commitSha: null,
      markdown: null,
      htmlUpdatedAt: at,
    };
    server.handle("issues.summaries", value([summary]));
    server.handle("pullRequests.artifacts", (input) =>
      value(
        input && typeof input === "object" && "html" in input
          ? { items: [], hasNextPage: true, html: "<p>Sample</p>" }
          : { items: [artifact], hasNextPage: true },
      )(),
    );

    const batch = { ...scope, projectId: project, keys: ["7", "8"] };
    for (const keys of [[], Array<string>(65).fill("7"), ["s".repeat(129)]]) {
      await expect(rpc.call("issues.summaries", { ...batch, keys })).rejects.toMatchObject({
        code: "precondition",
      });
    }
    await expect(rpc.call("issues.summaries", batch)).resolves.toEqual([summary]);
    const page = { projectId: project, repository, number: 7, page: 1, headSha: "sample-sha" };
    await expect(rpc.call("pullRequests.artifacts", { ...page, page: 0 })).rejects.toMatchObject({
      code: "precondition",
    });
    await expect(rpc.call("pullRequests.artifacts", page)).resolves.toEqual({
      items: [artifact],
      hasNextPage: true,
    });
    const html = { ...page, html: { number: 4, updatedAt: at } };
    await expect(rpc.call("pullRequests.artifacts", html)).resolves.toEqual({
      items: [],
      hasNextPage: true,
      html: "<p>Sample</p>",
    });
    expect(requests()).toEqual([
      { tag: "issues.summaries", payload: batch },
      { tag: "pullRequests.artifacts", payload: page },
      { tag: "pullRequests.artifacts", payload: html },
    ]);
  });

  it("sends a sample paste only with operate scope", async () => {
    const input = { threadId: threadId("thread-1"), value: "sample-paste" };
    const output = { file: "/sample/private/value" };
    server.handle("secrets.storePasted", value(output));
    await expect(rpc.call("secrets.storePasted", input)).rejects.toMatchObject({
      requiredScope: "orchestration:operate",
    });
    scopes = ["orchestration:operate"];
    for (const invalid of [" ", "s".repeat(4097)]) {
      await expect(
        rpc.call("secrets.storePasted", { ...input, value: invalid }),
      ).rejects.toMatchObject({
        code: "precondition",
      });
    }
    await expect(rpc.call("secrets.storePasted", input)).resolves.toEqual(output);
    expect(requests()).toEqual([{ tag: "secrets.storePasted", payload: input }]);
  });

  it("resolves a publish host and sends optional forge identity and publication fields", async () => {
    const target = { provider: "gitlab", cwd: "/sample" };
    const identity = { accountId: "account-1", host, provider: "gitlab", viewer: "sample" };
    const publication = {
      repository: {
        provider: "gitlab",
        nameWithOwner: repository,
        url: "https://forge.invalid/sample/repository",
        sshUrl: "git@forge.invalid:sample/repository.git",
      },
      remoteName: "origin",
      remoteUrl: "git@forge.invalid:sample/repository.git",
      branch: "main",
      status: "remote_added",
    };
    server.handle("sourceControl.publishHost", value({ host }));
    server.handle("pullRequests.routingIdentity", value(identity));
    server.handle("sourceControl.publishRepository", value(publication));

    await expect(rpc.call("sourceControl.publishHost", target)).resolves.toEqual({ host });
    await expect(rpc.call("pullRequests.routingIdentity", { host })).resolves.toEqual(identity);
    await expect(rpc.call("pullRequests.routingIdentity", { host, repository })).resolves.toEqual(
      identity,
    );
    const input = { ...target, repository, visibility: "private" as const };
    scopes = ["source-control:write"];
    await expect(rpc.call("sourceControl.publishRepository", input)).resolves.toEqual(publication);
    await expect(
      rpc.call("sourceControl.publishRepository", { ...input, expectedHost: host }),
    ).resolves.toEqual(publication);
    expect(requests()).toEqual([
      { tag: "sourceControl.publishHost", payload: target },
      { tag: "pullRequests.routingIdentity", payload: { host } },
      { tag: "pullRequests.routingIdentity", payload: { host, repository } },
      { tag: "sourceControl.publishRepository", payload: input },
      { tag: "sourceControl.publishRepository", payload: { ...input, expectedHost: host } },
    ]);
  });

  it("sends project settings and gateway operations with stock scopes", async () => {
    const approval = {
      projectId: project,
      instanceId: providerInstanceId("sample"),
      server: "t3-code" as const,
      tool: "sample-tool",
    };
    const patch = {
      autoUpdateProviders: false,
      revokeCodexMcpToolApprovals: [approval],
      setAgentMcpServerOff: { name: "sample", off: true },
      removeProjectMcpServer: { projectId: project, name: "sample" },
    };
    const result = { autoUpdateProviders: false, disabledAgentMcpServers: ["sample"] };
    const projectInput = { projectId: project };
    const serverInput = { ...projectInput, server: "sample" };
    const callback = { ...serverInput, callbackUrl: "http://localhost:9/callback?code=sample" };
    const removing = { server: "sample", removingFrom: project };
    server.handle("server.updateSettings", value(result));
    server.handle("mcpGateway.servers", value({ enabled: true, servers: [], ...projectInput }));
    server.handle(
      "mcpGateway.signIn.start",
      value({ authorizationUrl: "https://forge.invalid/sign-in" }),
    );
    server.handle("mcpGateway.signIn.complete", value({ signedInAt: at }));
    server.handle("mcpGateway.signOut", value(null));

    await expect(rpc.call("mcpGateway.servers", projectInput)).resolves.toMatchObject(projectInput);
    await expect(rpc.call("mcpGateway.signOut", removing)).rejects.toMatchObject({
      requiredScope: "providers:manage",
    });
    scopes = ["settings:write"];
    const projectRemoval = { patch: { removeProjectMcpServer: patch.removeProjectMcpServer } };
    await expect(rpc.call("server.updateSettings", projectRemoval)).rejects.toMatchObject({
      requiredScope: "providers:manage",
    });
    scopes = ["providers:manage"];
    await expect(rpc.call("server.updateSettings", projectRemoval)).rejects.toMatchObject({
      requiredScope: "settings:write",
    });
    const providerOnly = { autoUpdateProviders: false };
    await expect(rpc.call("server.updateSettings", { patch: providerOnly })).resolves.toEqual(
      result,
    );
    scopes = ["settings:write", "providers:manage"];
    await expect(rpc.call("server.updateSettings", { patch })).resolves.toEqual(result);
    await expect(rpc.call("mcpGateway.signIn.start", serverInput)).resolves.toHaveProperty(
      "authorizationUrl",
    );
    await expect(rpc.call("mcpGateway.signIn.complete", callback)).resolves.toEqual({
      signedInAt: at,
    });
    await expect(rpc.call("mcpGateway.signOut", removing)).resolves.toBeUndefined();
    const removingEnvironment = { server: "sample", removingFrom: null };
    await expect(rpc.call("mcpGateway.signOut", removingEnvironment)).resolves.toBeUndefined();
    expect(requests()).toEqual([
      { tag: "mcpGateway.servers", payload: projectInput },
      { tag: "server.updateSettings", payload: { patch: providerOnly } },
      { tag: "server.updateSettings", payload: { patch } },
      { tag: "mcpGateway.signIn.start", payload: serverInput },
      { tag: "mcpGateway.signIn.complete", payload: callback },
      { tag: "mcpGateway.signOut", payload: removing },
      { tag: "mcpGateway.signOut", payload: removingEnvironment },
    ]);
  });
});
