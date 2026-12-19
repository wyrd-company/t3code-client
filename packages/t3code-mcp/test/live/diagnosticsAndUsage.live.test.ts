// ---
// relationships:
//   verifies: mcp
// ---
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { ProfileManager, TARGET_T3_CODE_VERSION, schemas } from "@wyrd-company/t3code-lib";
import { expect, it } from "vite-plus/test";
import { z } from "zod";
import { quotaInstance, startQuotaServer } from "../../../t3code-cli/test/support/liveQuota.ts";
import { waitFor } from "../../../t3code-lib/test/live/liveClient.ts";

it("polls stock usage, provider limits, mounted disks and resource buckets through MCP", async () => {
  const { server, homePath, setQuota, quotaReads } = await startQuotaServer();
  const { client: upstream } = server;
  const mcp = new Client({ name: "sample-diagnostics-reader", version: "1.0.0" });
  const stream = upstream.rpc.stream(
    "subscribeResourceTelemetry",
    {},
    { signal: AbortSignal.timeout(80_000) },
  );
  const samples = stream[Symbol.asyncIterator]();

  async function call(name: string, args: Record<string, unknown> = {}) {
    const result = await mcp.callTool({ name, arguments: args });
    expect(Boolean(result.isError)).toBe(false);
    return z.record(z.string(), z.unknown()).parse(result.structuredContent);
  }

  try {
    const descriptor = await upstream.server.environment();
    expect(descriptor.serverVersion).toBe(TARGET_T3_CODE_VERSION);
    expect(descriptor.orchestrationProtocolVersion).toBe(2);
    const profiles = new ProfileManager({ configDir: NodePath.join(homePath, "profile") });
    const pairing = await upstream.auth.createPairingCredential({
      label: "Sample MCP reader",
      scopes: ["orchestration:read", "diagnostics:read"],
    });
    await profiles.pair({ name: "sample", url: server.baseUrl }, pairing.credential);
    await mcp.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["dist/cli.js", "serve", "--profile", "sample"],
        env: { T3C_CONFIG_HOME: profiles.configDir },
        stderr: "pipe",
      }),
    );
    expect(await samples.next()).toMatchObject({ done: false, value: { kind: "item" } });

    const status = async (fresh?: boolean) => {
      const result = await call("provider_status", { instanceId: quotaInstance, fresh });
      return schemas.provider.ServerProvider.array().parse(result?.["providers"])[0]?.usageLimits;
    };
    expect((await status(true))?.windows[0]?.usedPercent).toBe(12);
    const initialReads = await quotaReads();
    await setQuota(42);
    expect((await status())?.windows[0]?.usedPercent).toBe(12);
    expect(await quotaReads()).toBe(initialReads);
    expect((await status(true))?.windows[0]?.usedPercent).toBe(42);
    expect(await quotaReads()).toBe(initialReads + 1);

    const consent = await call("provider_status", { instanceId: "opencode", fresh: true });
    expect(consent?.["providers"]).toMatchObject([
      { instanceId: "opencode", usageLimits: { needsUsageAccess: true } },
    ]);

    const claudeHome = NodePath.join(homePath, "sample-claude");
    const project = NodePath.join(claudeHome, "projects", "sample-project");
    const transcript = NodePath.join(project, "sample-session.jsonl");
    await NodeFSP.mkdir(project, { recursive: true });
    const day = new Date().toISOString().slice(0, 10);
    const writeUsage = (id: number, outputTokens: number) =>
      NodeFSP.appendFile(
        transcript,
        JSON.stringify({
          type: "assistant",
          timestamp: `${day}T12:00:00Z`,
          requestId: `sample-request-${id}`,
          sessionId: "sample-session",
          message: {
            id: `sample-message-${id}`,
            model: "claude-fable-5",
            usage: { input_tokens: 10, output_tokens: outputTokens },
          },
        }) + "\n",
      );
    await writeUsage(1, 7);
    await upstream.rpc.call("server.updateSettings", {
      patch: {
        providerInstances: {
          claudeAgent: {
            driver: schemas.common.ProviderDriverKind.parse("claudeAgent"),
            enabled: true,
            usageAccess: "allowed",
            config: { homePath: claudeHome },
          },
        },
      },
    });
    const usageWindow = { sinceDay: day, untilDay: day, timeZone: "Etc/UTC", awaitRefresh: true };
    const usage = async (ifRevision?: string) =>
      schemas.usage.UsageSummary.parse(await call("usage_summary", { ...usageWindow, ifRevision }));
    const first = await usage();
    expect(first.buckets.some((bucket) => bucket.totals.outputTokens === 7)).toBe(true);
    if (!first.revision) throw new Error("Expected a stock usage revision.");
    const unchanged = await usage(first.revision);
    expect(unchanged).toMatchObject({ revision: first.revision, notModified: true, buckets: [] });
    expect(unchanged.sources.map(({ fingerprint }) => fingerprint.provider)).toEqual(
      first.sources.map(({ fingerprint }) => fingerprint.provider),
    );
    expect(unchanged.pricing.status).toEqual(first.pricing.status);
    expect(unchanged.accessRequests).toEqual(first.accessRequests);
    await writeUsage(2, 9);
    const changed = await usage(first.revision);
    expect(changed.revision).not.toBe(first.revision);
    expect(changed.notModified).not.toBe(true);
    expect(changed.buckets.some((bucket) => bucket.totals.outputTokens === 16)).toBe(true);

    const host = await waitFor(async () => {
      const stock = await upstream.diagnostics.hostResources();
      const throughMcp = schemas.resourceTelemetry.HostResourcesSnapshot.parse(
        await call("server_host_resources"),
      );
      if (stock.sampledAt !== throughMcp.sampledAt) return undefined;
      expect(throughMcp).toEqual(stock);
      return throughMcp;
    }, "matching stock host resource samples");
    if (host.disks === undefined) {
      console.log("Stock host resource snapshot omitted mounted disks.");
    } else {
      expect(host.disks.length).toBeGreaterThan(0);
      expect(
        host.disks.every((disk) => disk.totalBytes > 0 && disk.freeBytes <= disk.totalBytes),
      ).toBe(true);
      console.log(
        `Verified ${host.disks.length} stock disk rows, including exact bytes and markers.`,
      );
    }

    const window = { windowMs: 120_000, bucketMs: 1_000, maxProcesses: 1 };
    const history = await waitFor(
      async () => {
        const full = await call("server_resource_history", window);
        const buckets = schemas.resourceTelemetry.ResourceTelemetryHistoryBucket.array().parse(
          full?.["buckets"],
        );
        if (buckets.filter(({ maxProcessCount }) => maxProcessCount > 0).length < 4)
          return undefined;
        return { full, buckets };
      },
      "four stock resource buckets with measurements",
      { timeoutMs: 25_000 },
    );
    expect(history.full?.["incremental"]).toBeUndefined();
    expect(history.full?.["topProcesses"]).toHaveLength(1);
    const boundary = history.buckets.findLast(({ maxProcessCount }) => maxProcessCount > 0);
    if (!boundary) throw new Error("Expected a measured stock resource bucket.");
    const tail = await call("server_resource_history", {
      ...window,
      sinceTimestamp: Date.parse(boundary.startedAt),
    });
    expect(tail?.["incremental"]).toBe(true);
    expect(tail?.["topProcesses"]).toHaveLength(1);
    const tailBuckets = schemas.resourceTelemetry.ResourceTelemetryHistoryBucket.array().parse(
      tail?.["buckets"],
    );
    expect(tailBuckets.length).toBeLessThan(history.buckets.length);
    expect(tailBuckets.some(({ startedAt }) => startedAt === boundary.startedAt)).toBe(true);
    console.log(
      "Verified fresh quota, usage revision match and miss, and an overlapping telemetry tail.",
    );
  } finally {
    try {
      await samples.return?.();
      await mcp.close();
    } finally {
      await server.stop();
    }
  }
});
