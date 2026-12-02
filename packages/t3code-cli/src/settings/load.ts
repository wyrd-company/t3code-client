// ---
// relationships:
//   implements: configuration
// ---
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { normalizeVaultAddress, T3PreconditionError } from "@wyrd-company/t3code-lib";
import { parseDocument } from "yaml";
import { settingsFields, settingsSchema } from "./definition.ts";

type Token = { file: string } | { value: string };
type Auth = { mode: "token"; token: Token } | { mode: "none" };
type Vault = { address?: string; mount?: string; path?: string; "ca-file"?: string };
type Layer = {
  "credential-store"?: "file" | "vault";
  vault?: Vault & { auth?: Auth };
};
export type Settings =
  | { "credential-store": "file" }
  | { "credential-store": "vault"; vault: Vault & { address: string; auth: Auth } };

export class ConfigurationError extends T3PreconditionError {}

export async function loadSettings(
  configDir: string,
  options: Record<string, unknown>,
  env = process.env,
): Promise<Settings> {
  const explicit = options["config"] as string | undefined;
  const envFile = env["T3C_CONFIG"];
  const path = explicit ?? envFile;
  const filePath =
    path === undefined
      ? NodePath.join(configDir, "config.yml")
      : resolvePath(
          path,
          process.cwd(),
          "config path",
          explicit === undefined ? "T3C_CONFIG" : "--config",
        );
  const file = await readFileLayer(filePath, path !== undefined);
  const flags = layer(
    derive((field) => field.flag && options[field.flag]),
    "flags",
    process.cwd(),
  );
  const selected =
    flags["credential-store"] ?? env["T3C_CREDENTIAL_STORE"] ?? file["credential-store"] ?? "file";
  const addressAlias = env["BAO_ADDR"] ?? env["VAULT_ADDR"];
  const tokenAlias = env["BAO_TOKEN"] ?? env["VAULT_TOKEN"];
  const derivedAuth = settingsFields.some(
    (field) => field.path[1] === "auth" && env[field.env] !== undefined,
  );
  const useAliasToken = selected === "vault" && !derivedAuth && tokenAlias !== undefined;
  const environment = layer(
    derive(
      (field) =>
        env[field.env] ??
        (selected === "vault" && (field.path[1] !== "auth" || useAliasToken)
          ? field.aliases.map((name) => env[name]).find((value) => value !== undefined)
          : undefined),
    ),
    "environment",
    process.cwd(),
  );
  if (selected === "file") return { "credential-store": "file" };

  const vault = { ...file.vault, ...environment.vault, ...flags.vault };
  if (vault.address === undefined) {
    throw new ConfigurationError("Vault settings require vault.address.");
  }
  const envAddress = environment.vault?.address ?? file.vault?.address;
  const aliasTokenAddress =
    env["BAO_TOKEN"] !== undefined
      ? (env["BAO_ADDR"] ?? addressAlias)
      : (env["VAULT_ADDR"] ?? addressAlias);
  const envAuthAddress =
    useAliasToken && aliasTokenAddress !== undefined
      ? address(aliasTokenAddress, "environment", process.cwd())
      : envAddress;
  const auth = flags.vault?.auth ?? environment.vault?.auth ?? file.vault?.auth;
  const authAddress =
    flags.vault?.auth !== undefined
      ? vault.address
      : environment.vault?.auth !== undefined
        ? envAuthAddress
        : file.vault?.address;
  if (auth === undefined || authAddress !== vault.address) {
    throw new ConfigurationError(
      "Vault settings require vault.auth bound to the effective vault.address. Set both in the same layer or supply auth in a higher layer.",
    );
  }
  return {
    "credential-store": "vault",
    vault: { mount: "secret", path: "t3c/profiles", ...vault, address: vault.address, auth },
  };
}

async function readFileLayer(path: string, explicit: boolean): Promise<Layer> {
  const source = explicit ? "explicit config file" : "default config.yml";
  let text: string;
  try {
    text = await NodeFSP.readFile(path, "utf8");
  } catch (error) {
    if (!explicit && error instanceof Error && "code" in error && error.code === "ENOENT") {
      return {};
    }
    throw new ConfigurationError(`Could not read the ${source}.`);
  }
  let raw: unknown;
  try {
    const doc = parseDocument(text, { schema: "core" });
    if (doc.errors.length !== 0 || doc.warnings.length !== 0) throw new Error();
    raw = doc.contents === null ? {} : doc.toJS({ maxAliasCount: 20 });
  } catch {
    throw new ConfigurationError(`The ${source} must contain valid YAML.`);
  }
  return layer(raw, source, NodePath.dirname(path));
}

function derive(pick: (field: (typeof settingsFields)[number]) => unknown): unknown {
  const raw: Record<string, unknown> = {};
  for (const field of settingsFields) {
    const value = pick(field);
    if (value === undefined) continue;
    let target = raw;
    for (const key of field.path.slice(0, -1)) {
      target[key] ??= {};
      target = target[key] as Record<string, unknown>;
    }
    target[field.path.at(-1)!] = value;
  }
  const auth = (raw as { vault?: { auth?: Partial<{ mode: string; token: Token }> } }).vault?.auth;
  if (auth?.token !== undefined) auth.mode ??= "token";
  return raw;
}

function layer(raw: unknown, source: string, directory: string): Layer {
  const parsed = settingsSchema.safeParse(raw);
  if (!parsed.success) {
    const paths = [
      ...new Set(
        parsed.error.issues.map((issue) =>
          issue.path.length ? issue.path.join(".") : "configuration keys",
        ),
      ),
    ];
    const authHint = paths.some((path) => path.startsWith("vault.auth"))
      ? " Token mode requires exactly one token source and none mode takes no token."
      : "";
    throw new ConfigurationError(`Invalid ${paths.join(", ")} in the ${source}.${authHint}`);
  }
  // Defaults apply after merging. A missing field must not shadow a lower layer.
  const result = raw as Layer;
  const vault = result.vault;
  if (vault === undefined) return result;
  if (vault.address !== undefined) vault.address = address(vault.address, source, directory);
  if (vault["ca-file"] !== undefined) {
    vault["ca-file"] = resolvePath(vault["ca-file"], directory, "vault.ca-file", source);
  }
  const auth = vault.auth;
  if (auth !== undefined) {
    // Enforce source exclusivity directly as the schema converter can accept
    // nested oneOf branches with references without applying their constraints.
    const token = "token" in auth ? auth.token : undefined;
    const file = token && "file" in token ? token.file : undefined;
    const value = token && "value" in token ? token.value : undefined;
    if (
      auth.mode === "token" ? (file === undefined) === (value === undefined) : token !== undefined
    ) {
      throw new ConfigurationError(
        `Invalid vault.auth in the ${source}. Token mode requires exactly one token source and none mode takes no token.`,
      );
    }
    if (auth.mode === "token" && file !== undefined) {
      auth.token = { file: resolvePath(file, directory, "vault.auth.token.file", source) };
    }
  }
  return result;
}

function address(value: string, source: string, directory: string): string {
  try {
    return normalizeVaultAddress(value, directory);
  } catch {
    throw new ConfigurationError(`Invalid vault.address in the ${source}. Use HTTPS or unix://.`);
  }
}

function resolvePath(value: string, directory: string, field: string, source: string): string {
  if (value.trim().length === 0 || value.includes("\0")) {
    throw new ConfigurationError(`Invalid ${field} in the ${source}. Supply a file path.`);
  }
  return NodePath.resolve(
    directory,
    value.startsWith("~/") ? NodePath.join(NodeOS.homedir(), value.slice(2)) : value,
  );
}
