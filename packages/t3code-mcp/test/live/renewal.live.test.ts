// ---
// relationships:
//   verifies: mcp
// ---
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { generateDpopKey, ProfileManager, T3Client } from "@wyrd-company/t3code-lib";
import { expect, it } from "vite-plus/test";

it("renews a saved proof-bound profile when an MCP tool authenticates", async () => {
  const url = process.env["T3_LIVE_URL"]!;
  const issuer = T3Client.create({ baseUrl: url, accessToken: process.env["T3_LIVE_TOKEN"]! });
  const configDir = await mkdtemp(join(tmpdir(), "t3code-mcp-renewal-"));
  const profiles = new ProfileManager({ configDir });
  const name = "sample-renewal";
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["dist/cli.js", "serve", "--profile", name],
    env: { T3C_CONFIG_HOME: configDir, T3_SERVER_URL: "", T3_TOKEN: "" },
    stderr: "pipe",
  });
  const mcp = new Client({ name: "sample-renewal-client", version: "1.0.0" });
  try {
    const { credential } = await issuer.auth.createPairingCredential({
      label: "sample-mcp-renewal",
      scopes: ["orchestration:read"],
    });
    await profiles.pair({ name, url }, credential, { dpopKey: generateDpopKey() });
    const { credentials } = await profiles.resolveProfile(name);
    const old = await credentials.load();
    // Move the client's renewal deadline into the past without changing the live server clock.
    await credentials.save({ ...old, expiresAt: "2000-01-01T00:00:00.000Z" });
    await mcp.connect(transport);
    const answer = await mcp.callTool({ name: "server_host_resources", arguments: {} });
    expect(Boolean(answer.isError)).toBe(false);
    const renewed = await credentials.load();
    expect(renewed.accessToken !== old.accessToken).toBe(true);
    expect(renewed.dpopKey?.d === old.dpopKey?.d).toBe(true);
    expect(Date.parse(renewed.expiresAt!) > Date.now()).toBe(true);
  } finally {
    await mcp.close();
    await issuer.close();
    await rm(configDir, { recursive: true, force: true });
  }
});
