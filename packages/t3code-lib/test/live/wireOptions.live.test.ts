import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { T3Client } from "../../src/index.ts";
import { isUnknownVariant, providerInstanceId } from "../../src/schemas/common.ts";
import {
  KEYBINDINGS_DEFAULTS_DIGEST,
  SERVER_SETTINGS_DEFAULTS_DIGEST,
} from "../../src/schemas/settingsWire.ts";
import { usageDay } from "../../src/schemas/usage.ts";
import { connect, firstItem, hasLiveServer, modelSelection, waitFor } from "./liveClient.ts";
import { startPeerServer } from "./peerServer.ts";

describe.skipIf(!hasLiveServer)("stock 0.1.18 wire negotiation", () => {
  it("decodes compact shell and thread reads and revalidates a bounded snapshot", async () => {
    const client = T3Client.create({
      baseUrl: process.env["T3_LIVE_URL"] ?? "",
      accessToken: process.env["T3_LIVE_TOKEN"] ?? "",
      ackWindow: 4,
    });
    const { projectId } = await client.projects.createNew({ name: "Sample compact reads" });
    const thread = await client.threads.create({
      projectId,
      title: "Sample thread",
      modelSelection,
    });
    try {
      const http = await client.routes.call("orchestration.shellSnapshot", {
        query: { compactShell: "1", compactIds: "1" },
      });
      expect(http.threads).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: thread.id, status: "idle" })]),
      );
      const options = { signal: AbortSignal.timeout(10_000) };
      const stream = client.rpc.stream(
        "orchestration.subscribeShell",
        {
          compactShell: true,
          compactIds: true,
          acceptShellDeltas: true,
        },
        options,
      );
      const snapshot = await firstItem(stream, (item) =>
        !isUnknownVariant<"kind">(item) && item.kind === "snapshot" ? item.snapshot : undefined,
      );
      expect(snapshot.threads.some((row) => row.id === thread.id)).toBe(true);
      const family = await client.rpc.call("orchestration.getThreadFamily", {
        threadId: thread.id,
        compactShell: true,
        compactIds: true,
      });
      expect(family.threads.some((row) => row.id === thread.id)).toBe(true);
      const emptyPage = await client.rpc.call("orchestration.getOlderSettledThreads", {
        before: { settledAt: new Date().toISOString() },
        limit: 0,
        compactShell: true,
        compactIds: true,
      });
      expect(emptyPage.threads).toEqual([]);
      expect(
        (
          await client.rpc.call("orchestration.getArchivedShellSnapshot", {
            compactShell: true,
            compactIds: true,
          })
        ).threads,
      ).not.toContainEqual(expect.objectContaining({ id: thread.id }));

      const projection = await client.rpc.call("orchestration.getThreadProjection", {
        threadId: thread.id,
        fields: ["checkpoints", "subagents"],
        omitCheckpointFiles: true,
        acceptPrunedOffWindowMessages: true,
      });
      expect(projection).toMatchObject({
        thread: { id: thread.id },
        checkpoints: [],
        visibleTurnItems: [],
      });
      const search = await client.rpc.call("orchestration.searchThread", {
        threadId: thread.id,
        query: "sample",
        providerInstanceId: providerInstanceId("codex"),
      });
      expect(search.totalMatches).toBe(0);

      const bounded = {
        params: { threadId: thread.id },
        query: { compactIds: "1", compactTurnItems: "1" },
      } as const;
      const first = await client.routes.call(
        "orchestration.threadBoundedSnapshotConditional",
        bounded,
      );
      expect(first.status).toBe(200);
      expect(first.body?.projection.thread.id).toBe(thread.id);
      const etag = first.headers.get("etag");
      expect(etag).toMatch(/^W\//u);
      const cached = await client.routes.call("orchestration.threadBoundedSnapshotConditional", {
        ...bounded,
        headers: { "if-none-match": etag ?? "" },
      });
      expect(cached).toMatchObject({ status: 304, body: undefined });
    } finally {
      await client.threads.delete(thread.id);
      await client.projects.delete(projectId, { force: true });
      await client.close();
    }
  });

  it("negotiates stock sparse settings and override digests, and falls back on a mismatch", async () => {
    const client = connect();
    const baseline = (await client.server.getConfig()).settings.hiddenThreadTags ?? [];
    const hiddenThreadTags = ["sample-wire-tag"];
    const rule = { key: "mod+shift+f8", command: "script.sample-1.run" } as const;
    const overrides = {
      overridesOnly: true,
      keybindingsDefaultsDigest: KEYBINDINGS_DEFAULTS_DIGEST,
    };
    try {
      const added = await client.rpc.call("server.upsertKeybinding", { ...rule, ...overrides });
      expect(added.overridesOnly).toBe(true);
      expect(added.keybindings.some((entry) => entry.shortcut.key === "f8")).toBe(true);
      const removed = await client.rpc.call("server.removeKeybinding", { ...rule, ...overrides });
      expect(removed.overridesOnly).toBe(true);
      expect(removed.keybindings.some((entry) => entry.shortcut.key === "f8")).toBe(false);
      const updates = client.rpc.stream(
        "subscribeServerConfig",
        {
          sparseSettings: true,
          settingsDefaultsDigest: SERVER_SETTINGS_DEFAULTS_DIGEST,
          keybindingsOverridesOnly: true,
          keybindingsDefaultsDigest: KEYBINDINGS_DEFAULTS_DIGEST,
          discoveryDeltas: true,
          checkStampDeltas: true,
        },
        { signal: AbortSignal.timeout(30_000) },
      );
      let sawPatch = false;
      for await (const item of updates) {
        if (item.kind === "decode-error") throw item.error;
        const event = item.value;
        if (isUnknownVariant<"type">(event)) continue;
        if (event.type === "compactSnapshot") {
          expect(event.config.sparseSettings).toBeDefined();
          expect(event.config.settings).toBeUndefined();
          expect(event.config.keybindingsOverridesOnly).toBe(true);
          const sparse = await client.rpc.call("server.updateSettings", {
            patch: { hiddenThreadTags },
            sparseResult: true,
            settingsDefaultsDigest: SERVER_SETTINGS_DEFAULTS_DIGEST,
          });
          expect(sparse).toMatchObject({
            _tag: "SparseServerSettings",
            settings: { hiddenThreadTags },
          });
        }
        if (
          event.type === "settingsPatched" &&
          Object.hasOwn(event.payload.set, "hiddenThreadTags")
        ) {
          expect(event.payload.set["hiddenThreadTags"]).toEqual(hiddenThreadTags);
          sawPatch = true;
          break;
        }
      }
      expect(sawPatch).toBe(true);
      const fallback = await client.rpc.call("server.updateSettings", {
        patch: { hiddenThreadTags: baseline },
        sparseResult: true,
        settingsDefaultsDigest: "sample-mismatch",
      });
      expect(fallback).toHaveProperty("providerInstances");
      expect(fallback).not.toHaveProperty("_tag");
    } finally {
      await client.rpc.call("server.removeKeybinding", rule);
      await client.rpc.call("server.updateSettings", { patch: { hiddenThreadTags: baseline } });
      await client.close();
    }
  });

  it("reads conditional usage and incremental telemetry", async () => {
    // Incremental history requires continuous samples. Use an owned server
    // so this assertion has its own sample window.
    const server = await startPeerServer();
    const { client } = server;
    const telemetry = client.rpc.stream(
      "subscribeResourceTelemetry",
      {},
      {
        signal: AbortSignal.timeout(80_000),
      },
    );
    const samples = telemetry[Symbol.asyncIterator]();
    try {
      expect(await samples.next()).toMatchObject({ done: false, value: { kind: "item" } });
      const day = usageDay("2000-01-01");
      const window = { sinceDay: day, untilDay: day, timeZone: "Etc/UTC", maxStaleMs: 60_000 };
      const summary = await client.rpc.call("server.getUsageSummary", window);
      expect(summary.revision).toBeTruthy();
      const unchanged = await client.rpc.call("server.getUsageSummary", {
        ...window,
        ifRevision: summary.revision,
      });
      expect(unchanged).toMatchObject({ notModified: true, buckets: [] });
      for (const name of [
        "server.getProcessResourceHistory",
        "server.getResourceTelemetryHistory",
      ] as const) {
        const query = { windowMs: 20_000, bucketMs: 1_000 };
        const { initial, update } = await waitFor(
          async () => {
            const history = await client.rpc.call(name, query);
            const sampled = history.buckets.filter((bucket) => bucket.maxProcessCount > 0);
            if (sampled.length < 4) return undefined;
            const boundary = sampled.at(-1)!;
            const update = await client.rpc.call(name, {
              ...query,
              sinceTimestamp: Date.parse(boundary.startedAt),
            });
            // A gap in the sidecar samples can require a full reply until it leaves the window.
            return update.incremental === true ? { initial: history, update } : undefined;
          },
          `${name} to return incremental telemetry after a sampled cursor`,
          { timeoutMs: 35_000 },
        );
        expect(update.buckets.length).toBeLessThan(initial.buckets.length);
      }
    } finally {
      try {
        await samples.return?.();
      } finally {
        await server.stop();
      }
    }
  });

  it("reads scoped PR refreshes, compact working-tree status and review completion", async () => {
    const client = connect();
    const { projectId, workspaceRoot: cwd } = await client.projects.createNew({
      name: "Sample review wire",
    });
    try {
      const scoped = firstItem(
        client.rpc.stream(
          "pullRequests.subscribeRefreshes",
          { scoped: true },
          {
            signal: AbortSignal.timeout(10_000),
          },
        ),
        (value) => (typeof value === "number" ? undefined : value),
      );
      await client.rpc.call("pullRequests.invalidate", {});
      expect(await scoped).toMatchObject({
        revision: expect.any(Number),
        streamId: expect.any(String),
      });

      await NodeFSP.writeFile(NodePath.join(cwd, "sample-untracked.txt"), "Sample");
      const refreshed = await client.rpc.call("vcs.refreshStatus", {
        cwd,
        omitResult: true,
        localOnly: true,
      });
      expect(refreshed).toMatchObject({ omitted: true });
      const full = await client.vcs.status({ cwd, localOnly: true });
      expect(full.workingTree.files.map((file) => file.path)).toContain("sample-untracked.txt");
      const local = await firstItem(
        client.rpc.stream(
          "subscribeVcsStatus",
          { cwd, omitWorkingTreeFiles: true },
          {
            signal: AbortSignal.timeout(10_000),
          },
        ),
        (value) =>
          !isUnknownVariant<"_tag">(value) && value._tag === "snapshot" ? value.local : undefined,
      );
      expect(local.workingTree).toMatchObject({
        files: [],
        filesOmitted: true,
        fileCount: full.workingTree.files.length,
        filesDigest: expect.any(String),
      });

      const review = await client.rpc.call("review.getDiffPreview", {
        cwd,
        sourceKind: "working-tree",
        metadataOnly: true,
        includeFileFingerprints: true,
        trackedOnly: true,
      });
      expect(review.completionToken).toBeTruthy();
      const completion = await client.rpc.call("review.getDiffPreview", {
        cwd,
        sourceKind: "working-tree",
        completionToken: review.completionToken,
        completionDelta: true,
        metadataOnly: true,
        includeFileFingerprints: true,
      });
      expect(completion.completionMode).toBe("append-files");
      expect(completion.sources.flatMap((source) => source.files ?? [])).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: "sample-untracked.txt",
            fingerprint: expect.any(String),
          }),
        ]),
      );
    } finally {
      await client.projects.delete(projectId, { force: true });
      await client.close();
    }
  });
});
