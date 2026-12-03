// ---
// relationships:
//   implements: library-auth
// ---
import { T3AuthError, T3HttpError, T3PreconditionError } from "../errors.ts";
import type { StoredCredentials } from "./credentialStore.ts";

export class RenewalConflict extends T3PreconditionError {
  constructor() {
    super("The stored credential changed during renewal.");
  }
}

export function pairingRenewalDue(credential: StoredCredentials, now: number): boolean {
  if (!credential.accessToken || !credential.dpopKey || !credential.expiresAt) return false;
  if (Date.parse(credential.expiresAt) - now > 60_000) return false;
  // T3 Code signs the rnw claim in its session token. This hint only schedules renewal.
  // The server verifies the signature, eligibility, and proof key during the exchange.
  const parts = credential.accessToken.split(".");
  if (parts.length !== 2) return false;
  try {
    const payload: unknown = JSON.parse(Buffer.from(parts[0]!, "base64url").toString("utf8"));
    return (
      typeof payload === "object" &&
      payload !== null &&
      "kind" in payload &&
      payload.kind === "session" &&
      "rnw" in payload &&
      payload.rnw === 1
    );
  } catch {
    return false;
  }
}

export function isPairingRenewalRejection(error: unknown): boolean {
  return error instanceof T3HttpError && [400, 401, 403, 404, 405, 501].includes(error.status);
}

export function pairingRenewalRejected(): T3AuthError {
  return new T3AuthError("The pairing session could not be renewed. Pair again with a new link.", {
    code: "auth_invalid",
    status: 401,
    method: "POST",
    path: "/oauth/token",
    body: undefined,
    reason: "pairing_renewal_rejected",
  });
}

export function pairingRenewalConflict(): T3AuthError {
  return new T3AuthError(
    "The stored credential changed during renewal. Retry with the current profile.",
    {
      code: "auth_invalid",
      status: 401,
      method: "LOCAL",
      path: "profile",
      body: undefined,
      reason: "pairing_renewal_conflict",
    },
  );
}
