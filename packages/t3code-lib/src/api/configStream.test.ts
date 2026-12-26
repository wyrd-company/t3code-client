import * as NodeFS from "node:fs";
import { expect, it } from "vite-plus/test";
import { FakeT3Server } from "../../test/support/fakeServer.ts";
import { RpcClient } from "../rpc/client.ts";
import { rpcMethods } from "../rpc/registry.ts";
import { applyServerProviderDeltas } from "../schemas/providerDelta.ts";
import {
  expandSnapshotUnchangedConfig,
  ServerConfig,
  serverConfigSnapshotDigest,
} from "../schemas/server.ts";
import { HttpTransport } from "../transport/http.ts";
import { RpcConnection } from "../transport/rpcConnection.ts";
import { SocketTransport } from "../transport/socket.ts";
import { ServerApi } from "./server.ts";

const config = ServerConfig.parse(
  JSON.parse(
    NodeFS.readFileSync(new URL("../../test/fixtures/server-config.json", import.meta.url), "utf8"),
  ),
);
const descriptors = [{ id: "sample-option", label: "Sample option", type: "boolean" }];
const profiles = { sample: descriptors };
const compactModel = {
  slug: "sample-model",
  name: "Sample Model",
  isCustom: false,
  capabilities: { optionProfileId: "sample", futureCapability: true },
};
const inlineCapabilities = { optionDescriptors: descriptors, futureCapability: true };
const compactWorkspace = {
  cwd: "/sample",
  checkedAt: "2026-01-01T00:00:00Z",
  slashCommands: [],
  skills: [],
  models: [compactModel],
};
const pressure = {
  memory: "severe",
  cpu: "none",
  io: "elevated",
  disk: "none",
  diskFreeBytes: 2_000_000,
  severeSince: { memory: 1_000 },
  heaviestAgents: [
    { threadId: null, agent: "sample-agent", memoryBytes: 1_500_000, cpuCores: null },
  ],
};

it("negotiates cached config and applies returned provider check stamps", async () => {
  const baseProvider = config.providers[0];
  if (!baseProvider) throw new Error("Expected a provider in the stock fixture");
  const before = "2026-01-01T00:00:00Z";
  const after = "2026-01-02T00:00:00Z";
  const provider = {
    ...baseProvider,
    checkedAt: before,
    catalogDigest: "sample-catalog",
    usageLimits: { checkedAt: before, windows: [] },
    versionAdvisory: {
      status: "unknown",
      currentVersion: null,
      latestVersion: null,
      updateCommand: null,
      message: null,
      checkedAt: before,
    },
  };
  const cached = ServerConfig.parse({
    ...config,
    providers: [provider],
    hostPressure: pressure,
    serverTime: before,
  });
  const event = {
    version: 1,
    type: "snapshotUnchanged",
    serverTime: after,
    providerCheckStamps: [
      {
        instanceId: provider.instanceId,
        checkedAt: after,
        usageLimitsCheckedAt: after,
        versionAdvisoryCheckedAt: null,
      },
    ],
  };
  const digest = serverConfigSnapshotDigest(cached);
  const server = await FakeT3Server.start();
  const connection = new RpcConnection(new SocketTransport({ url: async () => server.wsUrl }));
  const api = new ServerApi(
    new RpcClient(connection, rpcMethods),
    new HttpTransport({ baseUrl: server.httpUrl, getAccessToken: async () => undefined }),
  );
  try {
    server.handle("subscribeServerConfig", (payload) => {
      const known = rpcMethods.subscribeServerConfig.payload.parse(payload).knownConfigDigest;
      return {
        kind: "stream",
        chunks: [[known === digest ? event : { version: 1, type: "snapshot", config: cached }]],
      };
    });
    for (const options of [{}, { knownConfigDigest: "stale" }, { knownConfigDigest: digest }]) {
      for await (const result of api.watchConfig(options)) {
        if (!("type" in result) || result.type !== "snapshotUnchanged") {
          expect(options.knownConfigDigest).not.toBe(digest);
          expect(result).toMatchObject({ type: "snapshot" });
          continue;
        }
        expect(options.knownConfigDigest).toBe(digest);
        expect(result).toEqual(event);
        const updated = expandSnapshotUnchangedConfig(cached, result);
        expect(updated).not.toHaveProperty("hostPressure");
        expect(updated).toMatchObject({
          serverTime: after,
          providers: [
            {
              checkedAt: after,
              usageLimits: { checkedAt: after },
              versionAdvisory: { checkedAt: null },
            },
          ],
        });
        expect(serverConfigSnapshotDigest(updated)).toBe(digest);
        expect(
          serverConfigSnapshotDigest({
            ...updated,
            settings: { ...updated.settings, environmentName: "Changed" },
          }),
        ).not.toBe(digest);
      }
    }
  } finally {
    await connection.close();
    await server.close();
  }
});

it("decodes compact configuration and pressure on the wire and expands model options in the facade", async () => {
  const baseProvider = config.providers[0];
  if (!baseProvider) throw new Error("Expected a provider in the stock fixture");
  const provider = {
    ...baseProvider,
    models: [compactModel],
    workspaceSnapshots: [compactWorkspace],
  };
  const delta = { ...provider, models: undefined, slashCommands: undefined, skills: undefined };
  const inlineWorkspace = {
    ...compactWorkspace,
    models: [{ ...compactModel, capabilities: inlineCapabilities }],
  };
  const snapshot = {
    version: 1,
    type: "compactSnapshot",
    config: {
      ...config,
      providers: [provider],
      modelCapabilityProfiles: profiles,
      hostPressure: pressure,
    },
  };
  const statuses = {
    version: 1,
    type: "providerStatuses",
    payload: { providers: [provider], modelCapabilityProfiles: profiles },
  };
  const deltas = {
    version: 1,
    type: "providerStatusDeltas",
    payload: { providers: [delta], modelCapabilityProfiles: profiles },
  };
  const pressureEvent = { version: 1, type: "hostPressureUpdated", payload: pressure };
  const invalid = {
    ...pressureEvent,
    payload: { ...pressure, heaviestAgents: [{ ...pressure.heaviestAgents[0], memoryBytes: -1 }] },
  };
  const options = { hostPressure: true, modelCapabilityProfiles: true, providerStatusDeltas: true };

  expect(rpcMethods.subscribeServerConfig.success.parse(snapshot)).toMatchObject({
    type: "compactSnapshot",
    config: { modelCapabilityProfiles: profiles, hostPressure: pressure },
  });
  expect(
    rpcMethods.subscribeServerConfig.payload.safeParse({ modelCapabilityProfiles: "true" }).success,
  ).toBe(false);
  expect(rpcMethods.subscribeServerConfig.payload.safeParse({ hostPressure: "true" }).success).toBe(
    false,
  );
  const server = await FakeT3Server.start();
  const connection = new RpcConnection(new SocketTransport({ url: async () => server.wsUrl }));
  const api = new ServerApi(
    new RpcClient(connection, rpcMethods),
    new HttpTransport({ baseUrl: server.httpUrl, getAccessToken: async () => undefined }),
  );
  try {
    server.handle("subscribeServerConfig", (payload) => {
      expect(payload).toEqual(options);
      return {
        kind: "stream",
        chunks: [[snapshot], [statuses], [deltas], [invalid], [pressureEvent]],
      };
    });
    const watched = [];
    for await (const event of api.watchConfig(options)) watched.push(event);
    expect(watched).toHaveLength(5);
    expect(watched[0]).toMatchObject({
      type: "snapshot",
      config: {
        hostPressure: pressure,
        providers: [
          { models: [{ capabilities: inlineCapabilities }], workspaceSnapshots: [inlineWorkspace] },
        ],
      },
    });
    expect(watched[0]).not.toHaveProperty("config.modelCapabilityProfiles");
    expect(watched[1]).toMatchObject({
      type: "providerStatuses",
      payload: {
        providers: [
          { models: [{ capabilities: inlineCapabilities }], workspaceSnapshots: [inlineWorkspace] },
        ],
      },
    });
    expect(watched[1]).not.toHaveProperty("payload.modelCapabilityProfiles");
    const event = watched[2];
    expect(event).toMatchObject({
      type: "providerStatusDeltas",
      payload: { providers: [{ workspaceSnapshots: [inlineWorkspace] }] },
    });
    expect(event).not.toHaveProperty("payload.providers.0.models");
    expect(event).not.toHaveProperty("payload.modelCapabilityProfiles");
    const first = watched[0];
    if (
      !first ||
      !("type" in first) ||
      first.type !== "snapshot" ||
      !event ||
      !("type" in event) ||
      event.type !== "providerStatusDeltas"
    ) {
      throw new Error("Expected normalized snapshot and provider delta");
    }
    const applied = applyServerProviderDeltas(first.config.providers, event.payload.providers);
    expect(applied[0]?.models[0]?.capabilities).toEqual(inlineCapabilities);
    expect(watched[3]).toMatchObject({ kind: "decode-error" });
    expect(watched[4]).toEqual(pressureEvent);
  } finally {
    await connection.close();
    await server.close();
  }
});
