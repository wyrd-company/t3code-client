// ---
// relationships:
//   implements: library-auth
//   references: profiles
// ---
import * as NodeCrypto from "node:crypto";
import { z } from "zod";
import { T3PreconditionError } from "../errors.ts";
import type { CredentialSource } from "../profiles/profileManager.ts";
import {
  checkedStoredCredentials,
  sameCredentials,
  type StoredCredentials,
} from "./credentialStore.ts";
import { normalizeVaultAddress, T3VaultCredentialError, vaultRequest } from "./vaultTransport.ts";

export interface VaultCredentialSourceOptions {
  /** HTTPS URL or unix:// followed by a Unix socket path. */
  address: string;
  /** KV v2 mount. Defaults to secret. */
  mount?: string;
  /** Dedicated path prefix for this set of profiles. Defaults to t3c/profiles. */
  path?: string;
  /** PEM CA bundle for HTTPS. Unused over a Unix socket. */
  caFile?: string;
  /** Resolve the token for each request. Omit for an authenticating agent or proxy. */
  token?: () => Promise<string> | string;
}

const envelope = z.looseObject({
  data: z.looseObject({
    data: z.looseObject({ server: z.string(), credentials: z.unknown() }),
    metadata: z.looseObject({ version: z.number().int().positive() }),
  }),
});
const deleted = z.looseObject({
  data: z.looseObject({
    data: z.null(),
    metadata: z.looseObject({
      version: z.number().int().positive(),
      deletion_time: z.string(),
      destroyed: z.boolean(),
    }),
  }),
});
const missing = z.looseObject({ errors: z.tuple([]) });
const written = z.looseObject({ data: z.looseObject({ version: z.number().int().positive() }) });

/** Store profile credentials in OpenBao or Vault KV v2, including proof-bound keys. */
export function vaultCredentialSource(options: VaultCredentialSourceOptions): CredentialSource {
  const address = normalizeVaultAddress(options.address);
  const mount = vaultPath(options.mount ?? "secret", "mount");
  const prefix = vaultPath(options.path ?? "t3c/profiles", "path");
  const transport = { ...options, address };
  return (profile) => {
    // JSON string encoding preserves exact names, including escaped UTF-16 code units.
    const key = NodeCrypto.createHash("sha256").update(JSON.stringify(profile.name)).digest("hex");
    const dataPath = `/v1/${mount}/data/${prefix}/${key}`;
    const metadataPath = `/v1/${mount}/metadata/${prefix}/${key}`;
    async function read() {
      const reply = await vaultRequest(transport, "read", dataPath);
      const payload = parseJson(reply.body);
      if (reply.status === 404 && isAbsent(payload)) return undefined;
      if (reply.status !== 200) throw statusError("read", reply.status);
      const read = envelope.safeParse(payload);
      if (!read.success) {
        throw new T3VaultCredentialError("read", "Expected an OpenBao/Vault KV v2 record.");
      }
      if (read.data.data.data.server !== profile.url) {
        throw new T3VaultCredentialError(
          "read",
          "The stored credential belongs to another server.",
        );
      }
      return {
        credentials: checked("read", read.data.data.data.credentials),
        version: read.data.data.metadata.version,
      };
    }
    async function write(credentials: StoredCredentials, version?: number): Promise<boolean> {
      const reply = await vaultRequest(transport, "write", dataPath, {
        data: { server: profile.url, credentials: checked("write", credentials) },
        ...(version === undefined ? {} : { options: { cas: version } }),
      });
      if (version !== undefined && reply.status === 400 && (await read())?.version !== version) {
        return false;
      }
      if (reply.status !== 200) throw statusError("write", reply.status);
      if (!written.safeParse(parseJson(reply.body)).success) {
        throw new T3VaultCredentialError(
          "write",
          "Expected an OpenBao/Vault KV v2 write response.",
        );
      }
      return true;
    }
    return {
      async load() {
        return (await read())?.credentials ?? {};
      },
      async save(credentials) {
        await write(credentials);
      },
      async saveRenewal(previous, renewed) {
        const current = await read();
        if (current === undefined || !sameCredentials(previous, current.credentials)) return false;
        return write(renewed, current.version);
      },
      async clear() {
        // Deleting data alone would leave older versions and the ability to undelete them.
        const reply = await vaultRequest(transport, "clear", metadataPath);
        if (reply.status !== 204) throw statusError("clear", reply.status);
      },
    };
  };
}

function vaultPath(value: string, field: "mount" | "path"): string {
  if (
    !value
      .split("/")
      .every((segment) => /^[A-Za-z0-9_.-]+$/.test(segment) && segment !== "." && segment !== "..")
  ) {
    throw new T3PreconditionError(
      `Vault ${field} must use nonempty, slash-separated path segments.`,
    );
  }
  return value;
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}

function isAbsent(payload: unknown): boolean {
  if (missing.safeParse(payload).success) return true;
  const result = deleted.safeParse(payload);
  if (!result.success) return false;
  const { destroyed, deletion_time: deletionTime } = result.data.data.metadata;
  return destroyed || deletionTime.length > 0;
}

function checked(action: "read" | "write", value: unknown): StoredCredentials {
  try {
    return checkedStoredCredentials(value);
  } catch {
    throw new T3VaultCredentialError(action, "The credential record has an invalid shape.");
  }
}

function statusError(
  operation: "read" | "write" | "clear",
  status: number,
): T3VaultCredentialError {
  const reason =
    status === 401 || status === 403
      ? "Check Vault authentication and policy permissions."
      : status === 404
        ? "Check the KV v2 mount and credential path."
        : "Check the Vault service and KV v2 configuration.";
  return new T3VaultCredentialError(operation, `HTTP ${status}. ${reason}`);
}
