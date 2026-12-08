// ---
// relationships:
//   verifies: command-line
// ---
import * as NodeChildProcess from "node:child_process";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { promisify } from "node:util";
import { ProfileManager, schemas } from "@wyrd-company/t3code-lib";
import { expect, it } from "vite-plus/test";
import { startScratchServer } from "../../../t3code-lib/test/live/peerServer.ts";

const execFile = promisify(NodeChildProcess.execFile);

it("reports consent and checks a positive scan age against stock usage from synthetic transcripts", async () => {
  const now = Date.now();
  const today = new Date(now).toISOString().slice(0, 10);
  const yesterday = new Date(now - 86_400_000).toISOString().slice(0, 10);
  let claudeHome = "";
  let transcript = "";
  function claudeLine(id: number, outputTokens: number, day: string) {
    return (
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
      }) + "\n"
    );
  }
  const server = await startScratchServer("t3-usage-freshness-", async (home) => {
    claudeHome = NodePath.join(home, ".claude");
    const project = NodePath.join(claudeHome, "projects", "sample-project");
    await NodeFSP.mkdir(project, { recursive: true });
    transcript = NodePath.join(project, "sample-session.jsonl");
    await NodeFSP.writeFile(transcript, claudeLine(1, 5, yesterday) + claudeLine(2, 7, today));
    return {};
  });
  const { client } = server;
  try {
    const { cwd } = await client.server.getConfig();
    const provider = {
      driver: schemas.common.ProviderDriverKind.parse("claudeAgent"),
      enabled: true,
      config: { homePath: claudeHome },
    };
    const setUsage = (allowed: boolean) =>
      client.rpc.call("server.updateSettings", {
        patch: {
          providerInstances: {
            claudeAgent: { ...provider, ...(allowed ? { usageAccess: "allowed" as const } : {}) },
            opencode: {
              driver: schemas.common.ProviderDriverKind.parse("opencode"),
              enabled: false,
              config: {},
            },
          },
        },
      });
    await setUsage(false);
    const profileHome = NodePath.join(cwd, "sample-usage-profile");
    const profiles = new ProfileManager({ configDir: profileHome });
    const pairing = await client.auth.createPairingCredential({
      label: "Sample usage reader",
      scopes: ["orchestration:read", "diagnostics:read"],
    });
    await profiles.pair({ name: "sample", url: server.baseUrl }, pairing.credential);
    const env = { ...process.env, T3C_CONFIG_HOME: profileHome, T3_SERVER_URL: "", T3_TOKEN: "" };
    const cli = async (args: string[]) =>
      (await execFile(process.execPath, ["dist/cli.js", ...args], { env, timeout: 45_000 })).stdout;
    const usage = (since: string, until: string, ...flags: string[]) => [
      "usage",
      "summary",
      "--since-day",
      since,
      "--until-day",
      until,
      "--time-zone",
      "Etc/UTC",
      ...flags,
    ];
    const report = async (args: string[]) =>
      schemas.usage.UsageSummary.parse(JSON.parse(await cli([...args, "--json"])).data);
    const outputTokens = (summary: Awaited<ReturnType<typeof report>>) =>
      summary.buckets
        .filter((bucket) => bucket.provider === "claude")
        .reduce((total, bucket) => total + bucket.totals.outputTokens, 0);
    const wide = usage(yesterday, today, "--await-refresh");
    const asked = await report(wide);
    expect(asked.accessRequests?.map(({ instanceId }) => instanceId)).toContain("claudeAgent");
    expect(outputTokens(asked)).toBe(0);
    expect(await cli(wide)).toContain("usage\tclaudeAgent\taccess required");
    if (!asked.revision)
      throw new Error("Expected a stock usage revision while consent is pending.");
    const blocked = await report([...wide, "--if-revision", asked.revision]);
    expect(blocked).toMatchObject({ notModified: true, buckets: [] });
    expect(blocked.accessRequests).toEqual(asked.accessRequests);

    const status = ["provider", "status", "opencode"];
    expect(JSON.parse(await cli([...status, "--json"])).data).toMatchObject([
      { instanceId: "opencode", usageLimits: { needsUsageAccess: true } },
    ]);
    expect(await cli(status)).toContain("usage\taccess required");
    expect(await cli([...status, "--fresh"])).toContain("usage\taccess required");

    await setUsage(true);
    const initial = await report(wide);
    expect(outputTokens(initial)).toBe(12);
    expect(initial.accessRequests?.map(({ instanceId }) => instanceId)).not.toContain(
      "claudeAgent",
    );
    if (!initial.revision) throw new Error("Expected a stock usage revision.");
    const conditional = [...wide, "--if-revision", initial.revision];
    const unchanged = await report(conditional);
    expect(unchanged).toMatchObject({ revision: initial.revision, notModified: true, buckets: [] });
    expect(unchanged.sources.map(({ fingerprint }) => fingerprint.provider)).toEqual(
      initial.sources.map(({ fingerprint }) => fingerprint.provider),
    );
    expect(unchanged.pricing.status).toEqual(initial.pricing.status);
    expect(unchanged.accessRequests).toEqual(initial.accessRequests);
    expect(await cli(conditional)).toContain("buckets\tunchanged");
    await NodeFSP.appendFile(transcript, claudeLine(3, 9, today));
    const bounded = await report([...wide, "--max-stale-ms", "60000"]);
    expect(outputTokens(bounded)).toBe(12);
    const narrow = await report(usage(today, today, "--max-stale-ms", "60000"));
    expect(outputTokens(narrow)).toBe(7);
    const expired = await report([...conditional, "--max-stale-ms", "1"]);
    expect(outputTokens(expired)).toBe(21);
    expect(expired.revision).not.toBe(initial.revision);
    expect(expired.notModified).not.toBe(true);
  } finally {
    await server.stop();
  }
});
