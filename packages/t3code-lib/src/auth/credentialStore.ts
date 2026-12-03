// ---
// relationships:
//   implements: library
// ---
import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { z } from "zod";

import { T3ConnectionError, T3DecodeError, T3Error } from "../errors.ts";
import {
  AuthGrantedScope,
  DpopPrivateJwk,
  ServerAuthSessionMethod,
  type AuthGrantedScope as AuthGrantedScopeType,
  type DpopPrivateJwk as DpopPrivateJwkType,
  type ServerAuthSessionMethod as ServerAuthSessionMethodType,
} from "../schemas/auth.ts";
import { IsoDateTime } from "../schemas/common.ts";

export interface StoredCredentials {
  accessToken?: string;
  /** As granted by the server; may include a scope this client does not know. */
  scopes?: AuthGrantedScopeType[];
  expiresAt?: string;
  sessionMethod?: ServerAuthSessionMethodType;
  /** Present for a proof-bound session: every request signs a DPoP proof with this key. */
  dpopKey?: DpopPrivateJwkType;
}

export interface CredentialStore {
  /** Read the saved credential, or an empty object when absent. */
  load(): Promise<StoredCredentials>;
  /** Persist validated credential metadata. */
  save(credentials: StoredCredentials): Promise<void>;
  /** Atomically save a renewal if the credential used to renew is still the one stored. */
  saveRenewal?(previous: StoredCredentials, renewed: StoredCredentials): Promise<boolean>;
  /** Forget the local credential without revoking the server session. */
  clear(): Promise<void>;
}

export function sameCredentials(a: StoredCredentials, b: StoredCredentials): boolean {
  return (
    a.accessToken === b.accessToken &&
    a.expiresAt === b.expiresAt &&
    a.sessionMethod === b.sessionMethod &&
    a.dpopKey?.d === b.dpopKey?.d &&
    (a.scopes ?? []).join(" ") === (b.scopes ?? []).join(" ")
  );
}

const StoredCredentialsSchema = z.looseObject({
  accessToken: z.string().min(1).optional(),
  scopes: z.array(AuthGrantedScope).optional(),
  expiresAt: IsoDateTime.optional(),
  sessionMethod: ServerAuthSessionMethod.optional(),
  dpopKey: DpopPrivateJwk.optional(),
});

/** Create an isolated in-memory credential store. */
export function memoryCredentialStore(initial: StoredCredentials = {}): CredentialStore {
  let current = clone(initial);
  return {
    async load() {
      return clone(current);
    },
    async save(credentials) {
      current = clone(credentials);
    },
    async clear() {
      current = {};
    },
  };
}

/** Create an atomic JSON credential store with 0600 files; the parent directory must exist. */
export function fileCredentialStore(path: string): CredentialStore {
  return {
    async load() {
      let text: string;
      try {
        text = await NodeFSP.readFile(path, "utf8");
      } catch (cause) {
        if (isMissing(cause)) return {};
        throw storageError("read", path, cause);
      }
      let raw: unknown;
      try {
        raw = JSON.parse(text) as unknown;
      } catch {
        throw new T3DecodeError(
          `credential file ${path}`,
          new z.ZodError([{ code: "custom", path: [], message: "Invalid credential JSON." }]),
          "[redacted]",
        );
      }
      return checkedStoredCredentials(raw, `credential file ${path}`);
    },
    async save(credentials) {
      const result = StoredCredentialsSchema.safeParse(credentials);
      if (!result.success) {
        throw new T3DecodeError(`credentials for ${path}`, result.error, credentials);
      }
      const temporaryPath = NodePath.join(
        NodePath.dirname(path),
        `.${NodePath.basename(path)}.${NodeCrypto.randomUUID()}.tmp`,
      );
      try {
        await NodeFSP.writeFile(temporaryPath, `${JSON.stringify(result.data, null, 2)}\n`, {
          encoding: "utf8",
          mode: 0o600,
          flag: "wx",
        });
        await NodeFSP.rename(temporaryPath, path);
      } catch (cause) {
        await NodeFSP.unlink(temporaryPath).catch(() => undefined);
        if (cause instanceof T3Error) throw cause;
        throw storageError("write", path, cause);
      }
    },
    async clear() {
      try {
        await NodeFSP.unlink(path);
      } catch (cause) {
        if (!isMissing(cause)) throw storageError("clear", path, cause);
      }
    },
  };
}

export function checkedStoredCredentials(
  raw: unknown,
  source = "stored credentials",
): StoredCredentials {
  const result = StoredCredentialsSchema.safeParse(raw);
  if (!result.success) throw new T3DecodeError(source, result.error, raw);
  return clone(result.data);
}

function clone(credentials: {
  accessToken?: string | undefined;
  scopes?: AuthGrantedScopeType[] | undefined;
  expiresAt?: string | undefined;
  sessionMethod?: ServerAuthSessionMethodType | undefined;
  dpopKey?: DpopPrivateJwkType | undefined;
}): StoredCredentials {
  return {
    ...(credentials.accessToken === undefined ? {} : { accessToken: credentials.accessToken }),
    ...(credentials.scopes === undefined ? {} : { scopes: [...credentials.scopes] }),
    ...(credentials.expiresAt === undefined ? {} : { expiresAt: credentials.expiresAt }),
    ...(credentials.sessionMethod === undefined
      ? {}
      : { sessionMethod: credentials.sessionMethod }),
    ...(credentials.dpopKey === undefined ? {} : { dpopKey: { ...credentials.dpopKey } }),
  };
}

function isMissing(cause: unknown): boolean {
  return (
    typeof cause === "object" &&
    cause !== null &&
    "code" in cause &&
    (cause as { code?: unknown }).code === "ENOENT"
  );
}

function storageError(action: string, path: string, cause: unknown): T3ConnectionError {
  return new T3ConnectionError("open_failed", `Could not ${action} credential file ${path}.`, {
    cause,
  });
}
