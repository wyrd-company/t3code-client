// ---
// relationships:
//   verifies: command-line
// ---
import * as NodeChildProcess from "node:child_process";
import * as NodePath from "node:path";
import { promisify } from "node:util";
import { ProfileManager, TARGET_T3_CODE_VERSION, schemas } from "@wyrd-company/t3code-lib";
import { expect, it } from "vite-plus/test";
import { quotaInstance, startQuotaServer } from "../support/liveQuota.ts";

const execFile = promisify(NodeChildProcess.execFile);

it("checks the live label and refreshes one provider's quota through the same paired profile", async () => {
  const { server, homePath, setQuota, quotaReads } = await startQuotaServer();
  const { client } = server;
  try {
    const profiles = new ProfileManager({ configDir: NodePath.join(homePath, "profile") });
    const pairing = await client.auth.createPairingCredential({
      label: "Sample provider status reader",
      scopes: ["orchestration:read"],
    });
    await profiles.pair({ name: "sample", url: server.baseUrl }, pairing.credential);
    const env = {
      ...process.env,
      T3C_CONFIG_HOME: profiles.configDir,
      T3_SERVER_URL: "",
      T3_TOKEN: "",
    };
    const cli = async (...args: string[]) =>
      (
        await execFile(process.execPath, ["dist/cli.js", ...args], {
          env,
          timeout: 45_000,
        })
      ).stdout;
    const info = async () =>
      schemas.environment.ExecutionEnvironmentDescriptor.parse(
        JSON.parse(await cli("server", "info", "--json")).data.environment,
      );
    const original = await info();
    expect(original.serverVersion).toBe(TARGET_T3_CODE_VERSION);
    expect(original.orchestrationProtocolVersion).toBe(2);
    const label = "Sample renamed environment";
    await client.rpc.call("server.updateSettings", { patch: { environmentName: label } });
    expect(await info()).toMatchObject({ label, environmentId: original.environmentId });
    expect((await cli("server", "info")).split("\n")[0]).toBe(
      `server\t${label}\t${TARGET_T3_CODE_VERSION}\tprotocol 2`,
    );
    await client.rpc.call("server.updateSettings", { patch: { environmentName: "" } });
    expect(await info()).toMatchObject({
      label: original.label,
      environmentId: original.environmentId,
    });
    expect((await cli("server", "info")).split("\n")[0]).toBe(
      `server\t${original.label}\t${TARGET_T3_CODE_VERSION}\tprotocol 2`,
    );

    const status = async (...flags: string[]) =>
      schemas.provider.ServerProvider.array().parse(
        JSON.parse(await cli("provider", "status", quotaInstance, ...flags, "--json")).data,
      )[0]?.usageLimits;
    expect((await status("--fresh"))?.windows[0]?.usedPercent).toBe(12);
    const initialReads = await quotaReads();
    await setQuota(37);
    expect((await status())?.windows[0]?.usedPercent).toBe(12);
    expect(await quotaReads()).toBe(initialReads);
    expect((await status("--fresh"))?.windows[0]?.usedPercent).toBe(37);
    expect(await quotaReads()).toBe(initialReads + 1);
    console.log("Verified live label rename/reset and one new provider quota read on --fresh.");
  } finally {
    await server.stop();
  }
});
