import { afterEach, beforeEach, expect, it } from "vite-plus/test";
import { FakeT3Server } from "../../test/support/fakeServer.ts";
import { RpcClient } from "../rpc/client.ts";
import { rpcMethods } from "../rpc/registry.ts";
import { HttpTransport } from "../transport/http.ts";
import { RpcConnection } from "../transport/rpcConnection.ts";
import { SocketTransport } from "../transport/socket.ts";
import { ServerApi } from "./server.ts";

let server: FakeT3Server;
let connection: RpcConnection;
let api: ServerApi;
let scopes: readonly string[];

beforeEach(async () => {
  server = await FakeT3Server.start();
  connection = new RpcConnection(new SocketTransport({ url: async () => server.wsUrl }));
  scopes = [];
  api = new ServerApi(
    new RpcClient(connection, rpcMethods, { getScopes: () => scopes }),
    new HttpTransport({ baseUrl: server.httpUrl, getAccessToken: async () => undefined }),
  );
});

afterEach(async () => {
  await connection.close();
  await server.close();
});

it("reads indexed Wrapped history with both required scopes", async () => {
  const history = {
    threads: ["sample-thread"],
    models: [{ name: "Sample", family: "codex" }],
    prompts: [{ t: 0, at: 1000, f: "codex", m: 0, phone: 1, untyped: 1 }],
    settled: [[0, 5000]],
    turns: [[0, 1200, 4900]],
    tasks: [{ t: 0, at: 3000, from: 0, to: 0 }],
    spend: {
      since: 1000,
      items: [{ t: 0, m: 0, d: "codex", usd: 0.25 }],
      byDay: [[0, 0, 0.25]],
    },
  };
  server.respond("server.getWrappedHistory", history);
  scopes = ["orchestration:read"];
  await expect(api.getWrappedHistory()).rejects.toMatchObject({
    requiredScope: "diagnostics:read",
  });
  scopes = ["diagnostics:read"];
  await expect(api.getWrappedHistory()).rejects.toMatchObject({
    requiredScope: "orchestration:read",
  });
  scopes = ["orchestration:read", "diagnostics:read"];
  await expect(api.getWrappedHistory()).resolves.toEqual(history);
  server.respond("server.getWrappedHistory", { ...history, turns: [[0, -1, 2]] });
  await expect(api.getWrappedHistory()).rejects.toMatchObject({ code: "decode" });
  expect(
    server.lastConnection.received.filter((entry) => entry["tag"] === "server.getWrappedHistory"),
  ).toMatchObject([{ payload: {} }, { payload: {} }]);
});

it("reports a bounded app error and returns the stock queue decision", async () => {
  const input = {
    runtime: "desktop",
    source: "react.error_boundary",
    errorTag: "TypeError",
    appFrames: ["assets/index-abc.js:1"],
  } satisfies Parameters<ServerApi["reportClientError"]>[0];
  server.respond("server.reportClientError", false);
  await expect(api.reportClientError(input)).rejects.toMatchObject({
    requiredScope: "orchestration:read",
  });
  scopes = ["orchestration:read"];
  await expect(api.reportClientError({ ...input, errorTag: "free text" })).rejects.toMatchObject({
    code: "precondition",
  });
  const frames = Array.from({ length: 9 }, () => "assets/index.js");
  await expect(api.reportClientError({ ...input, appFrames: frames })).rejects.toMatchObject({
    code: "precondition",
  });
  await expect(
    api.reportClientError({ ...input, appFrames: ["/sample/private.ts:1"] }),
  ).rejects.toMatchObject({ code: "precondition" });
  await expect(api.reportClientError(input)).resolves.toBe(false);
  expect(
    server.lastConnection.received.filter((entry) => entry["tag"] === "server.reportClientError"),
  ).toMatchObject([{ payload: input }]);
});

it("saves a telemetry choice and decodes the host's lock refusal", async () => {
  const input = {
    tier: "off",
    updatedAt: "2026-01-02T03:04:05.000Z",
    source: "fleet_sync",
  } as const;
  const status = { effectiveTier: "off", configuredTier: "off" };
  server.respond("server.setTelemetryTier", status);
  await expect(api.setTelemetryTier(input)).rejects.toMatchObject({
    requiredScope: "settings:write",
  });
  scopes = ["settings:write"];
  await expect(api.setTelemetryTier(input)).resolves.toEqual(status);
  const lock = { _tag: "TelemetryLockedError", lockedBy: "environment", effectiveTier: "off" };
  server.handle("server.setTelemetryTier", () => ({ kind: "fail", error: lock }));
  await expect(api.setTelemetryTier({ tier: "full", raise: true })).rejects.toMatchObject({
    record: lock,
  });
  expect(
    server.lastConnection.received.filter((entry) => entry["tag"] === "server.setTelemetryTier"),
  ).toMatchObject([{ payload: input }, { payload: { tier: "full", raise: true } }]);
});
