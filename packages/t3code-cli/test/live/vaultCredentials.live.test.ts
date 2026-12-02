// ---
// relationships:
//   verifies: configuration, library-auth
// ---
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import {
  fileCredentialStore,
  generateDpopKey,
  memoryCredentialStore,
  ProfileManager,
  T3Client,
} from "@wyrd-company/t3code-lib";
import { expect, it } from "vite-plus/test";
import { configuredProfiles } from "../../src/settings/configuredProfiles.ts";
import { loadSettings } from "../../src/settings/load.ts";
import { startOpenBao } from "./openBao.ts";

const openBao = process.env["T3_TEST_OPENBAO_BIN"];
it.skipIf(openBao === undefined)(
  "stores CLI pairing and imported tokens in a real OpenBao KV v2 mount and reopens proof-bound profiles",
  async () => {
    const directory = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "t3c-bao-live-"));
    const url = process.env["T3_LIVE_URL"]!;
    const issuerToken = process.env["T3_LIVE_TOKEN"]!;
    const issuer = T3Client.create({ baseUrl: url, accessToken: issuerToken });
    let bao: Awaited<ReturnType<typeof startOpenBao>> | undefined;
    try {
      bao = await startOpenBao(openBao!, directory);
      const mount = "profile-store";
      const prefix = "client/example";
      expect(
        (
          await bao.request("POST", `sys/mounts/${mount}`, {
            type: "kv",
            options: { version: "2" },
          })
        ).status,
      ).toBe(204);
      const policy = `
        path "${mount}/data/${prefix}/*" { capabilities = ["create", "read", "update"] }
        path "${mount}/metadata/${prefix}/*" { capabilities = ["delete"] }
      `;
      expect((await bao.request("PUT", "sys/policies/acl/t3c", { policy })).status).toBe(204);
      const issued = await bao.request("POST", "auth/token/create", {
        policies: ["t3c"],
        no_default_policy: true,
        ttl: "15m",
      });
      expect(issued.status).toBe(200);
      const { client_token: vaultToken } = (issued.data as { auth: { client_token: string } }).auth;
      await NodeFSP.writeFile(NodePath.join(directory, "token"), `${vaultToken}\n`, {
        mode: 0o600,
      });
      const wrongToken = "sample-denied-vault-token";
      await NodeFSP.writeFile(NodePath.join(directory, "denied-token"), wrongToken, {
        mode: 0o600,
      });
      const config = [
        "credential-store: vault",
        "vault:",
        `  address: ${bao.address}`,
        `  mount: ${mount}`,
        `  path: ${prefix}`,
        "  auth:",
        "    mode: token",
        "    token:",
        "      file: token",
      ];
      await NodeFSP.writeFile(
        NodePath.join(directory, "config.yml"),
        [...config, `  ca-file: ${NodePath.basename(bao.caFile)}`].join("\n"),
      );
      const settings = await loadSettings(directory, {}, {});
      const backend = configuredProfiles(new ProfileManager({ configDir: directory }), settings);
      const knownSecrets = [vaultToken, issuerToken, wrongToken];
      const env = {
        HOME: directory,
        T3C_CONFIG_HOME: directory,
        PATH: process.env["PATH"],
        VAULT_SKIP_VERIFY: "true",
        VAULT_CACERT: "/does/not/exist.pem",
        VAULT_NAMESPACE: "sample-unwanted-namespace",
        VAULT_PROXY_ADDR: "http://127.0.0.1:1",
        HTTPS_PROXY: "http://127.0.0.1:1",
        NODE_USE_ENV_PROXY: "1",
      };
      function cli(args: string[], input?: string, overrides: NodeJS.ProcessEnv = {}) {
        const run = NodeChildProcess.spawnSync(
          process.execPath,
          ["dist/cli.js", ...args, "--json", "--log-level", "debug"],
          { env: { ...env, ...overrides }, encoding: "utf8", input, timeout: 20_000 },
        );
        if (run.error) throw new Error("CLI command did not finish.");
        const clean = !knownSecrets.some((secret) => (run.stdout + run.stderr).includes(secret));
        expect(clean, "credential values stay out of stdout and stderr").toBe(true);
        return {
          exit: run.status,
          value: JSON.parse(run.stdout) as {
            error?: { code: string; message: string };
            data?: { profiles?: { name: string; authenticated: boolean }[] };
          },
        };
      }
      async function pairing() {
        const { credential } = await issuer.auth.createPairingCredential({
          label: "sample-vault",
          scopes: ["orchestration:read"],
        });
        knownSecrets.push(credential);
        return credential;
      }
      const vaultKey = (name: string) =>
        `${prefix}/${NodeCrypto.createHash("sha256").update(JSON.stringify(name)).digest("hex")}`;

      expect(
        cli(
          ["auth", "pair", "--server", url, "--pairing-token-stdin", "--name", "paired"],
          `${await pairing()}\n`,
        ).exit,
      ).toBe(0);
      expect(cli(["project", "list"]).exit).toBe(0);
      expect(
        cli(
          ["auth", "pair", "--server", url, "--token-stdin", "--name", "imported"],
          `${issuerToken}\n`,
        ).exit,
      ).toBe(0);
      expect(await NodeFSP.readdir(NodePath.join(directory, "credentials"))).toEqual([]);

      const dpopKey = generateDpopKey();
      knownSecrets.push(dpopKey.d);
      const proof = { name: "proof", url };
      await backend.pair(proof, await pairing(), { dpopKey });
      const resolved = await backend.resolveProfile(proof.name);
      const stored = await resolved.credentials.load();
      expect(stored.dpopKey?.d === dpopKey.d, "proof-bound private key round trip").toBe(true);
      knownSecrets.push(stored.accessToken!);
      expect((await bao.request("GET", `${mount}/data/${vaultKey(proof.name)}`)).status).toBe(200);
      expect(cli(["auth", "switch", proof.name]).exit).toBe(0);
      expect(cli(["project", "list"]).exit).toBe(0);
      expect(
        cli(["auth", "status"]).value.data?.profiles?.map(({ authenticated }) => authenticated),
      ).toEqual([true, true, true]);

      const legacyKey = NodeCrypto.createHash("sha256").update(proof.name).digest("hex");
      await fileCredentialStore(NodePath.join(directory, "credentials", `${legacyKey}.json`)).save({
        accessToken: issuerToken,
      });
      const refused = cli([
        "project",
        "list",
        "--vault-auth-token-file",
        NodePath.join(directory, "denied-token"),
      ]);
      expect(refused).toMatchObject({
        exit: 1,
        value: {
          error: { code: "storage", message: expect.stringContaining("HTTP 403") },
        },
      });
      expect(cli(["project", "list", "--credential-store", "file"]).exit).toBe(0);
      expect(
        cli([
          "auth",
          "logout",
          proof.name,
          "--vault-auth-token-file",
          NodePath.join(directory, "denied-token"),
        ]).exit,
      ).toBe(1);
      expect((await backend.getCurrent())?.name).toBe(proof.name);

      const untrusted = NodePath.join(directory, "untrusted.yml");
      await NodeFSP.writeFile(untrusted, config.join("\n"));
      const rejected = cli(["project", "list", "--config", untrusted], undefined, {
        NODE_TLS_REJECT_UNAUTHORIZED: "0",
      });
      expect(rejected).toMatchObject({
        exit: 1,
        value: {
          error: { code: "storage", message: expect.stringContaining("TLS") },
        },
      });

      expect(cli(["auth", "logout", proof.name]).exit).toBe(0);
      expect((await bao.request("GET", `${mount}/metadata/${vaultKey(proof.name)}`)).status).toBe(
        404,
      );
      expect((await bao.request("GET", `${mount}/data/${vaultKey("paired")}`)).status).toBe(200);
      expect((await bao.request("GET", `${mount}/data/${vaultKey("imported")}`)).status).toBe(200);
      const session = T3Client.create({
        baseUrl: url,
        credentials: memoryCredentialStore(stored),
      });
      try {
        expect((await session.auth.sessionState()).authenticated).toBe(true);
      } finally {
        await session.close();
      }
    } finally {
      await issuer.close();
      await bao?.stop();
      await NodeFSP.rm(directory, { recursive: true, force: true });
    }
  },
);
