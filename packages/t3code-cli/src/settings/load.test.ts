// ---
// relationships:
//   verifies: configuration
// ---
import * as NodeFSP from "node:fs/promises";
import * as NodeHTTP from "node:http";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { ProfileManager } from "@wyrd-company/t3code-lib";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { loadSettings } from "./load.ts";
import { settingsFields } from "./definition.ts";
import { parse } from "yaml";
import { configuredProfiles, redactSettings } from "./configuredProfiles.ts";
import { main } from "../main.ts";
import type { CommandSurface } from "../registration.ts";

let directory: string;
const surface = JSON.parse(
  await NodeFSP.readFile(
    new URL("../../../../docs/specifications/command-line.cli.json", import.meta.url),
    "utf8",
  ),
) as CommandSurface;
beforeEach(async () => {
  directory = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "t3c-config-"));
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await NodeFSP.rm(directory, { recursive: true, force: true });
});

const basic = `credential-store: vault
vault:
  address: https://vault.example:443/base/
  auth:
    mode: token
    token:
      file: token.txt
`;

it("defaults to files and honors explicit paths, strict YAML and precedence", async () => {
  expect(await loadSettings(directory, {}, { BAO_ADDR: "http://not-used.example" })).toEqual({
    "credential-store": "file",
  });
  await NodeFSP.writeFile(NodePath.join(directory, "config.yml"), basic);
  const alternate = NodePath.join(directory, "alternate.yml");
  await NodeFSP.writeFile(alternate, basic.replace("token.txt", "alternate.txt"));
  await expect(
    loadSettings(directory, {}, { T3C_CONFIG: NodePath.join(directory, "missing.yml") }),
  ).rejects.toThrow("Could not read");
  const settings = await loadSettings(
    directory,
    { config: alternate, vaultMount: "flag-kv" },
    {
      T3C_CONFIG: "/not/used.yml",
      T3C_VAULT_ADDRESS: "https://VAULT.example/base",
      T3C_VAULT_MOUNT: "env-kv",
      T3C_VAULT_PATH: "env/profiles",
    },
  );
  expect(settings).toEqual({
    "credential-store": "vault",
    vault: {
      address: "https://vault.example/base",
      mount: "flag-kv",
      path: "env/profiles",
      auth: { mode: "token", token: { file: NodePath.join(directory, "alternate.txt") } },
    },
  });
  expect(await loadSettings(directory, { credentialStore: "file" }, {})).toEqual({
    "credential-store": "file",
  });
  for (const [yaml, message] of [
    [`${basic}unknown-key: sample\n`, "configuration keys"],
    [basic.replace("token.txt", "token.txt\n      value: sample"), "exactly one token source"],
    [basic.replace("token.txt", "token.txt\n      file: duplicate"), "valid YAML"],
    [basic.replace("  auth:", "  mount: invalid/../mount\n  auth:"), "vault.mount"],
  ] as const) {
    await NodeFSP.writeFile(alternate, yaml);
    await expect(
      loadSettings(directory, { config: alternate, credentialStore: "file" }, {}),
    ).rejects.toThrow(message);
  }
});

it("never carries lower-layer or aliased tokens to a different Vault address", async () => {
  await NodeFSP.writeFile(NodePath.join(directory, "config.yml"), basic);
  await expect(
    loadSettings(directory, { vaultAddress: "https://other.example" }, {}),
  ).rejects.toThrow("bound to the effective vault.address");
  await expect(
    loadSettings(
      directory,
      {},
      {
        T3C_VAULT_ADDRESS: "https://other.example",
        BAO_ADDR: "https://vault.example/base",
        BAO_TOKEN: "sample-token",
      },
    ),
  ).rejects.toThrow("bound to the effective vault.address");
  await expect(
    loadSettings(
      directory,
      {},
      {
        BAO_ADDR: "https://other.example",
        VAULT_ADDR: "https://vault.example/base",
        VAULT_TOKEN: "sample-token",
      },
    ),
  ).rejects.toThrow("bound to the effective vault.address");
  const settings = await loadSettings(
    directory,
    {
      vaultAddress: "unix://./agent.sock",
      vaultAuthMode: "none",
    },
    { BAO_ADDR: "https://vault.example/base", BAO_TOKEN: "sample-token" },
  );
  expect(settings).toMatchObject({
    vault: { address: `unix://${NodePath.resolve("agent.sock")}`, auth: { mode: "none" } },
  });
  const aliases = await loadSettings(
    directory,
    {},
    {
      BAO_ADDR: "https://bao.example",
      VAULT_ADDR: "https://vault.example",
      T3C_VAULT_AUTH_TOKEN_VALUE: "sample-derived",
      BAO_TOKEN: "sample-bao",
      VAULT_TOKEN: "sample-vault",
    },
  );
  expect(aliases).toMatchObject({
    vault: { address: "https://bao.example", auth: { token: { value: "sample-derived" } } },
  });
  expect(JSON.stringify(redactSettings(aliases))).not.toContain("sample-derived");
});

it("reaches relative config sockets and BAO_ADDR sockets without CA or proxy traffic", async () => {
  const sockets = NodeHTTP.createServer();
  const requests: { url?: string | undefined; token: unknown }[] = [];
  const socket = NodePath.join(directory, "test.sock");
  const stored = {
    data: {
      data: { server: "https://server.example", credentials: { accessToken: "sample-token" } },
      metadata: { version: 1 },
    },
  };
  sockets.on("request", (request, response) => {
    requests.push({ url: request.url, token: request.headers["x-vault-token"] });
    response.end(JSON.stringify(stored));
  });
  await new Promise<void>((resolve, reject) => {
    sockets.once("error", reject);
    sockets.listen(socket, resolve);
  });
  try {
    await NodeFSP.writeFile(
      NodePath.join(directory, "config.json"),
      '{"servers":{"sample":{"url":"https://server.example"}},"current":"sample"}',
    );
    await NodeFSP.writeFile(
      NodePath.join(directory, "config.yml"),
      "credential-store: vault\nvault:\n  address: unix://./test.sock\n  ca-file: missing.pem\n  auth:\n    mode: none\n",
    );
    const env = { VAULT_PROXY_ADDR: "http://127.0.0.1:1", HTTPS_PROXY: "http://127.0.0.1:1" };
    const profiles = new ProfileManager({ configDir: directory });
    for (const injected of [
      env,
      { ...env, BAO_ADDR: `unix://${socket}`, BAO_TOKEN: "sample-bao" },
    ]) {
      const settings = await loadSettings(directory, {}, injected);
      const resolved = await configuredProfiles(profiles, settings).resolve({ env: injected });
      expect(await resolved.credentials.load()).toEqual({ accessToken: "sample-token" });
    }
    expect(requests.map((request) => request.token)).toEqual([undefined, "sample-bao"]);
    for (const request of requests)
      expect(request.url).toMatch(/^\/v1\/secret\/data\/t3c\/profiles\//);
  } finally {
    await new Promise<void>((resolve) => sockets.close(() => resolve()));
  }
});

it("shows redacted settings and validates without reading secrets or touching Vault", async () => {
  vi.stubEnv("T3C_CONFIG_HOME", directory);
  for (const key of ["T3C_CONFIG", "BAO_ADDR", "BAO_TOKEN", "VAULT_ADDR", "VAULT_TOKEN"]) {
    vi.stubEnv(key, undefined);
  }
  await NodeFSP.writeFile(
    NodePath.join(directory, "config.yml"),
    basic.replace("file: token.txt", "value: sample-sensitive-token"),
  );
  let stdout = "";
  let stderr = "";
  const sink = {
    stdout: (text: string) => {
      stdout += text;
    },
    stderr: (text: string) => {
      stderr += text;
    },
  };
  expect(await main(["config", "show", "--json"], surface, sink)).toBe(0);
  expect(stdout).toContain("<redacted>");
  expect(stdout + stderr).not.toContain("sample-sensitive-token");
  await NodeFSP.writeFile(NodePath.join(directory, "config.yml"), basic);
  expect(
    await main(
      ["--config", NodePath.join(directory, "config.yml"), "config", "validate"],
      surface,
      sink,
    ),
  ).toBe(0);
  expect(stdout).toContain("Configuration is valid.");
  expect(stderr).toBe("");
});

it("keeps generated setting names unique and the CLI flags aligned with the schema", () => {
  const envs = settingsFields.flatMap((field) => [field.env, ...field.aliases]);
  expect(new Set(envs).size).toBe(envs.length);
  expect(envs).not.toContain("T3C_CONFIG");
  const flags = settingsFields
    .filter((field) => field.flag !== undefined)
    .map((field) => "--" + field.path.join("-"));
  expect(new Set(flags).size).toBe(flags.length);
  expect(flags).not.toContain("--config");
  expect(flags).not.toContain("--help");
  expect(flags).not.toContain("--version");
  const actual = surface["global-options"]
    .flatMap((option) => option.flags)
    .filter((flag) => flag === "--credential-store" || flag.startsWith("--vault-"));
  expect(actual.sort()).toEqual(flags.sort());
});

it("validates the authored Vault YAML examples against the runtime schema", async () => {
  const doc = await NodeFSP.readFile(
    new URL("../../../../docs/user/t3c/auth.md", import.meta.url),
    "utf8",
  );
  const examples = [...doc.matchAll(/```yaml\n([\s\S]*?)```/g)].map(([, yaml]) => yaml!);
  expect(examples).toHaveLength(2);
  for (const example of examples) {
    expect((parse(example) as Record<string, unknown>)["credential-store"]).toEqual("vault");
    await NodeFSP.writeFile(NodePath.join(directory, "config.yml"), example);
    await expect(loadSettings(directory, {}, {})).resolves.toMatchObject({
      "credential-store": "vault",
    });
  }
});
