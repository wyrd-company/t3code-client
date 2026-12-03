// ---
// relationships:
//   verifies: command-line
// ---
import * as NodeChildProcess from "node:child_process";
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { expect, it } from "vite-plus/test";
import { ProfileManager, T3Client } from "@wyrd-company/t3code-lib";

it("renews a real proof-bound pairing profile before an authenticated request", async () => {
  const url = process.env["T3_LIVE_URL"]!;
  const configDir = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "t3c-renewal-live-"));
  const issuer = T3Client.create({ baseUrl: url, accessToken: process.env["T3_LIVE_TOKEN"]! });
  const profile = "renewal-live";
  const profiles = new ProfileManager({ configDir });
  function cli(...args: string[]) {
    return NodeChildProcess.spawnSync(process.execPath, ["dist/cli.js", ...args, "--json"], {
      env: { ...process.env, T3C_CONFIG_HOME: configDir, T3_SERVER_URL: "", T3_TOKEN: "" },
      encoding: "utf8",
    });
  }
  let client: T3Client | undefined;
  try {
    const { credential } = await issuer.auth.createPairingCredential({
      label: "sample-renewal",
      scopes: ["orchestration:read"],
    });
    const paired = cli(
      "auth",
      "pair",
      `${url}/pair#token=${encodeURIComponent(credential)}`,
      "--name",
      profile,
      "--renewable",
    );
    expect(paired.status).toBe(0);
    const resolved = await profiles.resolveProfile(profile);
    client = T3Client.create(resolved);
    const previous = await resolved.credentials.load();
    expect(previous.dpopKey).toBeDefined();
    // Advance the CLI's renewal decision without changing the live server clock.
    const past = "2000-01-01T00:00:00.000Z";
    await resolved.credentials.save({ ...previous, expiresAt: past });
    const ran = cli("project", "list", "--server", url);
    expect(ran.status, ran.stderr).toBe(0);
    const persisted = await resolved.credentials.load();
    expect(persisted.accessToken !== previous.accessToken).toBe(true);
    expect(persisted.dpopKey?.d === previous.dpopKey?.d).toBe(true);
    const state = await client.auth.sessionState();
    expect(state.authenticated).toBe(true);
    expect(state.sessionId).toBeDefined();
    await issuer.auth.revokeClient(state.sessionId!);
    const refusedTicket = cli("project", "list", "--server", url);
    expect(refusedTicket.status).toBe(9);
    expect(JSON.parse(refusedTicket.stdout)).toMatchObject({
      error: { code: "auth_invalid", message: expect.stringContaining("t3c auth pair") },
    });
    await resolved.credentials.save({ ...persisted, expiresAt: past });
    const rejected = cli("project", "list", "--server", url);
    expect(rejected.status).toBe(9);
    expect(JSON.parse(rejected.stdout)).toMatchObject({
      error: {
        code: "auth_invalid",
        message: expect.stringContaining("t3c auth pair --renewable"),
      },
    });
  } finally {
    await client?.close();
    await issuer.close();
    await NodeFSP.rm(configDir, { recursive: true, force: true });
  }
});
