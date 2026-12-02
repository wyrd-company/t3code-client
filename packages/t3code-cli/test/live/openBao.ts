// ---
// relationships:
//   verifies: configuration
// ---
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";
import * as NodeHTTPS from "node:https";
import * as NodePath from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  freePort,
  hasExited,
  stopServerProcess,
} from "../../../t3code-lib/test/live/globalSetup.ts";

export async function startOpenBao(bin: string, home: string) {
  const port = await freePort();
  const address = `https://127.0.0.1:${port}`;
  const rootToken = NodeCrypto.randomBytes(32).toString("hex");
  const caFile = NodePath.join(home, "vault-ca.pem");
  const child = NodeChildProcess.spawn(
    bin,
    [
      "server",
      "-dev",
      "-dev-no-store-token",
      "-dev-tls",
      `-dev-tls-cert-dir=${home}`,
      `-dev-listen-address=127.0.0.1:${port}`,
    ],
    {
      env: { PATH: process.env["PATH"], HOME: home, BAO_DEV_ROOT_TOKEN_ID: rootToken },
      stdio: "ignore",
    },
  );
  let failed = false;
  child.on("error", () => {
    failed = true;
  });

  async function request(method: string, path: string, data?: unknown) {
    const ca = await NodeFSP.readFile(caFile);
    const body = data === undefined ? undefined : JSON.stringify(data);
    return new Promise<{ status: number; data: unknown }>((resolve, reject) => {
      const request = NodeHTTPS.request(
        `${address}/v1/${path}`,
        {
          method,
          ca,
          rejectUnauthorized: true,
          agent: false,
          signal: AbortSignal.timeout(2000),
          headers: {
            "X-Vault-Token": rootToken,
            ...(body === undefined
              ? {}
              : {
                  "Content-Type": "application/json",
                  "Content-Length": Buffer.byteLength(body),
                }),
          },
        },
        (response) => {
          let text = "";
          response.setEncoding("utf8").on("data", (chunk: string) => {
            text += chunk;
          });
          response.on("error", reject);
          response.on("end", () => {
            try {
              resolve({
                status: response.statusCode ?? 0,
                data: text === "" ? undefined : (JSON.parse(text) as unknown),
              });
            } catch {
              reject(new Error("OpenBao did not return JSON."));
            }
          });
        },
      );
      request.on("error", reject);
      request.end(body);
    });
  }

  try {
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      if (failed || hasExited(child)) break;
      const health = await request("GET", "sys/health").catch(() => undefined);
      if (health?.status === 200)
        return { address, caFile, request, stop: () => stopServerProcess(child) };
      await delay(100);
    }
    throw new Error("Isolated OpenBao TLS dev server did not start.");
  } catch (error) {
    if (!failed) await stopServerProcess(child);
    throw error;
  }
}
