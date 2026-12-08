import { expect, expectTypeOf, it } from "vite-plus/test";
import { RpcClient } from "./client.ts";
import { rpcMethods, type RpcMethods } from "./registry.ts";
import { RpcConnection } from "../transport/rpcConnection.ts";
import { SocketTransport } from "../transport/socket.ts";
import { FakeT3Server } from "../../test/support/fakeServer.ts";
import { providerInstanceId, threadId } from "../schemas/common.ts";
import { usageDay } from "../schemas/usage.ts";
import { canonicalJsonDigest, type SparseServerSettingsReply } from "../schemas/settingsWire.ts";
import type { ServerSettings } from "../schemas/server.ts";
import type { PullRequestRefreshSignal } from "../schemas/pullRequests.ts";
import type { VcsRefreshStatusResponse } from "../schemas/vcs.ts";
import type { StreamItem } from "./client.ts";

it("keeps default reply types and validates opted-in replies against the request", async () => {
  const server = await FakeT3Server.start();
  const connection = new RpcConnection(new SocketTransport({ url: async () => server.wsUrl }));
  const rpc: RpcClient<RpcMethods> = new RpcClient(connection, rpcMethods);
  server.handle("vcs.refreshStatus", () => ({
    kind: "value",
    value: { omitted: true, refsDigest: "sample" },
  }));
  server.handle("server.updateSettings", () => ({
    kind: "value",
    value: { _tag: "SparseServerSettings", settings: { environmentName: "Sample" } },
  }));
  server.handle("pullRequests.subscribeRefreshes", () => ({
    kind: "stream",
    chunks: [[{ revision: 1, streamId: "sample", reason: "invalidate" }]],
  }));
  try {
    const defaultStatus = rpc.call("vcs.refreshStatus", { cwd: "/sample" });
    expectTypeOf<Awaited<typeof defaultStatus>["workingTree"]["files"]>().toBeArray();
    await expect(defaultStatus).rejects.toMatchObject({ code: "decode" });
    const omitted = rpc.call("vcs.refreshStatus", { cwd: "/sample", omitResult: true });
    expectTypeOf(omitted).toEqualTypeOf<Promise<VcsRefreshStatusResponse>>();
    await expect(omitted).resolves.toEqual({ omitted: true, refsDigest: "sample" });

    const settings = rpc.call("server.updateSettings", {
      patch: { environmentName: "Sample" },
      sparseResult: true,
      settingsDefaultsDigest: "sample",
    });
    expectTypeOf(settings).toEqualTypeOf<Promise<ServerSettings | SparseServerSettingsReply>>();
    await expect(settings).resolves.toMatchObject({ _tag: "SparseServerSettings" });

    const legacy = rpc.stream("pullRequests.subscribeRefreshes", {});
    expectTypeOf(legacy).toEqualTypeOf<AsyncIterable<StreamItem<number>>>();
    await expect(legacy[Symbol.asyncIterator]().next()).resolves.toMatchObject({
      value: { kind: "decode-error" },
    });
    const scoped = rpc.stream("pullRequests.subscribeRefreshes", { scoped: true });
    expectTypeOf(scoped).toEqualTypeOf<AsyncIterable<StreamItem<PullRequestRefreshSignal>>>();
    for await (const item of scoped) {
      expect(item).toEqual({
        kind: "item",
        value: { revision: 1, streamId: "sample", reason: "invalidate" },
      });
    }
  } finally {
    await connection.close();
    await server.close();
  }
});

it("validates conditional reads, working-tree summaries and terminal generation cursors", () => {
  const history = { windowMs: 120_000, bucketMs: 5_000, sinceTimestamp: 123_000 };
  for (const method of [
    "server.getProcessResourceHistory",
    "server.getResourceTelemetryHistory",
  ] as const) {
    const { payload } = rpcMethods[method];
    expect(payload.parse(history)).toEqual(history);
    expect(payload.safeParse({ ...history, sinceTimestamp: -1 }).success).toBe(false);
  }
  const window = {
    sinceDay: usageDay("2030-01-02"),
    untilDay: usageDay("2030-01-02"),
    timeZone: "Etc/UTC",
    ifRevision: "sample",
  };
  expect(rpcMethods["server.getUsageSummary"].payload.parse(window)).toMatchObject(window);
  expect(
    rpcMethods["server.getUsageSummary"].payload.safeParse({ ...window, ifRevision: "" }).success,
  ).toBe(false);
  expect(
    rpcMethods.subscribeVcsStatus.payload.parse({ cwd: "/sample", omitWorkingTreeFiles: true }),
  ).toMatchObject({ omitWorkingTreeFiles: true });
  for (const method of ["terminal.attach", "terminal.observe"] as const) {
    const { payload } = rpcMethods[method];
    const cursor = {
      threadId: "sample",
      terminalId: "sample-terminal",
      afterSequence: 7,
      sessionGeneration: "first",
      maxHistoryBytes: 1_024,
    };
    expect(payload.parse(cursor)).toMatchObject(cursor);
    expect(payload.safeParse({ ...cursor, afterSequence: -1 }).success).toBe(false);
  }
});

it("uses the chosen provider, review completion and linked-thread opt-ins", () => {
  const search = {
    threadId: threadId("sample"),
    query: "sample",
    providerInstanceId: providerInstanceId("example"),
  };
  for (const name of ["orchestration.searchThread", "orchestration.searchThreadStream"] as const) {
    expect(rpcMethods[name].payload.parse(search)).toEqual(search);
  }
  const review = { cwd: "/sample", completionDelta: true, includeFileFingerprints: true };
  expect(rpcMethods["review.getDiffPreview"].payload.parse(review)).toEqual(review);
  const peer = {
    environmentId: "sample-environment",
    threadId: "sample",
    acceptCompactTurnItems: true,
    acceptDedupedBodies: true,
  };
  expect(rpcMethods["peerLinks.subscribeThread"].payload.parse(peer)).toEqual(peer);
  expect(
    rpcMethods["peerLinks.subscribeThread"].payload.safeParse({
      ...peer,
      acceptDedupedBodies: "true",
    }).success,
  ).toBe(false);
});

it("validates config stamp deltas and computes a deterministic stock digest", () => {
  const schema = rpcMethods.subscribeServerConfig.success;
  const at = "2030-01-02T03:04:05.000Z";
  const stamp = {
    version: 1,
    type: "checkStampsUpdated",
    payload: {
      providers: [{ instanceId: "sample", checkedAt: at }],
      usageLimitSources: [{ id: "sample", accounts: [{ index: 0, id: "sample", checkedAt: at }] }],
    },
  };
  expect(schema.parse(stamp)).toEqual(stamp);
  expect(
    schema.parse({
      ...stamp,
      payload: { providers: [{ instanceId: "sample", checkedAt: 7 }] },
    }),
  ).toMatchObject({ payload: { providers: [] } });
  expect(schema.safeParse({ ...stamp, payload: { providers: false } }).success).toBe(false);
  const discovery = {
    version: 1,
    type: "discoveryUpdated",
    payload: { shellRevealInFileManager: false },
  };
  expect(schema.parse(discovery)).toEqual(discovery);
  expect(canonicalJsonDigest({ b: "β", a: [1, undefined] })).toBe("1bc918d11680210f");
  expect(canonicalJsonDigest({ a: [1, null], b: "β", hidden: undefined })).toBe("1bc918d11680210f");
});
