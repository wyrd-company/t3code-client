import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { providerInstanceId, schemas } from "@wyrd-company/t3code-lib";
import { waitFor } from "../../../t3code-lib/test/live/liveClient.ts";
import { startScratchServer } from "../../../t3code-lib/test/live/peerServer.ts";

export const quotaInstance = providerInstanceId("sample-quota");

/** A stock server with a local provider process that never connects to an account. */
export async function startQuotaServer() {
  let log = "";
  let value = "";
  let binaryPath = "";
  let root = "";
  const server = await startScratchServer("t3-sample-quota-", async (home) => {
    root = home;
    log = NodePath.join(home, "sample-quota.log");
    value = NodePath.join(home, "sample-quota-value");
    binaryPath = NodePath.join(home, "sample-codex");
    const fake = await NodeFSP.readFile(
      new URL("../fixtures/sampleQuotaProvider.mjs", import.meta.url),
      "utf8",
    );
    const script = NodePath.join(home, "sample-quota.mjs");
    await NodeFSP.mkdir(NodePath.join(home, ".codex"));
    await NodeFSP.writeFile(script, fake);
    await NodeFSP.writeFile(
      binaryPath,
      `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`,
      { mode: 0o755 },
    );
    await NodeFSP.writeFile(value, "12");
    await NodeFSP.writeFile(log, "");
    return {
      SAMPLE_QUOTA_LOG: log,
      SAMPLE_QUOTA_VALUE: value,
      T3CODE_ENVIRONMENT_LABEL: undefined,
    };
  });
  try {
    const { client } = server;
    await client.rpc.call("server.updateSettings", {
      patch: {
        providerInstances: {
          [quotaInstance]: {
            driver: schemas.common.ProviderDriverKind.parse("codex"),
            enabled: true,
            usageAccess: "allowed",
            config: { binaryPath, homePath: NodePath.join(root, ".codex") },
          },
        },
      },
    });
    await waitFor(
      async () => {
        const [provider] = await client.server.providerStatus(quotaInstance);
        return provider?.auth.status === "authenticated" ? provider : undefined;
      },
      "the isolated quota provider to authenticate",
      { timeoutMs: 25_000 },
    );
    return {
      server,
      homePath: root,
      setQuota: (percent: number) => NodeFSP.writeFile(value, String(percent)),
      async quotaReads() {
        return (await NodeFSP.readFile(log, "utf8"))
          .split("\n")
          .filter((method) => method === "account/rateLimits/read").length;
      },
    };
  } catch (error) {
    await server.stop();
    throw error;
  }
}
