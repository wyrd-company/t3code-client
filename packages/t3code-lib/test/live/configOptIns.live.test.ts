// ---
// relationships:
//   verifies: library
// ---
import { describe, expect, it } from "vite-plus/test";
import { schemas, type ServerConfigWatchEvent } from "../../src/index.ts";
import { firstItem as firstWatchedItem } from "../../src/api/streamItems.ts";
import { connect, firstItem, hasLiveServer } from "./liveClient.ts";

const opts = () => ({ signal: AbortSignal.timeout(20_000) });

it.skipIf(!hasLiveServer)("matches stock 0.1.18's config snapshot digest", async () => {
  const client = connect();
  const options = { omitKeybindings: true, workspaceSnapshotsOnDemand: true } as const;
  try {
    const initial = await firstWatchedItem(
      client.server.watchConfig({ ...options, ...opts() }),
      "config",
    );
    if (!("type" in initial) || initial.type !== "snapshot") {
      throw new Error("Expected the initial stock config snapshot");
    }
    const knownConfigDigest = schemas.server.serverConfigSnapshotDigest(initial.config);
    const matched = await firstWatchedItem(
      client.server.watchConfig({ ...options, knownConfigDigest, ...opts() }),
      "matching config",
    );
    expect(matched).toMatchObject({ type: "snapshotUnchanged" });
    const stale = await firstWatchedItem(
      client.server.watchConfig({ ...options, knownConfigDigest: "stale", ...opts() }),
      "stale config",
    );
    expect(stale).toMatchObject({ type: "snapshot" });
  } finally {
    await client.close();
  }
});

describe.skipIf(!hasLiveServer)("stock 0.1.14 config stream opt-ins", () => {
  it("keeps an ordinary snapshot when compression is omitted and expands compact model catalogs", async () => {
    const client = connect();
    try {
      const plain = await firstItem(
        client.rpc.stream("subscribeServerConfig", {}, opts()),
        (event) => event,
      );
      expect(plain).toMatchObject({ type: "snapshot" });
      expect(plain).not.toHaveProperty("config.hostPressure");
      const options = { modelCapabilityProfiles: true, omitKeybindings: true };
      const compressed = await firstItem(
        client.rpc.stream("subscribeServerConfig", options, opts()),
        (event) => event,
      );
      if (!("type" in compressed) || compressed.type !== "compactSnapshot") {
        throw new Error("Expected the stock provider catalogs to use model capability profiles");
      }
      const model = compressed.config.providers
        .flatMap((provider) => provider.models)
        .find((model) => model.capabilities?.optionProfileId !== undefined);
      const profileId = model?.capabilities?.optionProfileId;
      if (profileId === undefined || compressed.config.modelCapabilityProfiles === undefined) {
        throw new Error("The compact snapshot did not contain a model profile");
      }
      const descriptors = compressed.config.modelCapabilityProfiles[profileId];
      expect(descriptors?.length).toBeGreaterThan(0);
      const expanded: ServerConfigWatchEvent = await firstWatchedItem(
        client.server.watchConfig({ ...options, ...opts() }),
        "config",
      );
      if (!("type" in expanded) || expanded.type !== "snapshot")
        throw new Error("Expected a normalized config snapshot");
      const expandedModel = expanded.config.providers
        .flatMap((provider) => provider.models)
        .find((entry) => entry.slug === model?.slug);
      expect(expandedModel?.capabilities?.optionDescriptors).toEqual(descriptors);
      expect(expandedModel?.capabilities?.optionProfileId).toBeUndefined();
    } finally {
      await client.close();
    }
  });

  it("advertises host pressure and sends measurements to opt-in subscribers", async () => {
    const client = connect();
    try {
      expect((await client.server.environment()).capabilities.hostPressure).toBe(true);
      const payload = await firstItem(
        client.rpc.stream(
          "subscribeServerConfig",
          {
            hostPressure: true,
            omitKeybindings: true,
          },
          opts(),
        ),
        (event) =>
          "type" in event && event.type === "hostPressureUpdated" ? event.payload : undefined,
      );
      expect(payload).toMatchObject({
        memory: expect.any(String),
        cpu: expect.any(String),
        io: expect.any(String),
        disk: expect.any(String),
        heaviestAgents: expect.any(Array),
      });
      expect(payload.diskFreeBytes === null || payload.diskFreeBytes >= 0).toBe(true);
    } finally {
      await client.close();
    }
  });
});
