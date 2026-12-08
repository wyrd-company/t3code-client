import { z } from "zod";
import { EnvironmentId, TrimmedNonEmptyString, forwardCompatibleLiteral } from "./common.ts";

export const RelayHostRequestStatus = forwardCompatibleLiteral([
  "pending",
  "approved",
  "linked",
  "rejected",
  "cancelled",
  "expired",
]);
export type RelayHostRequestStatus = z.infer<typeof RelayHostRequestStatus>;
export const RelayHostRequestId = TrimmedNonEmptyString.regex(/^hr_[A-Za-z0-9_-]{16,64}$/u);
export type RelayHostRequestId = z.infer<typeof RelayHostRequestId>;

/** Machine-supplied information shown to the approver. */
export const RelayHostRequestReported = z.looseObject({
  hostName: TrimmedNonEmptyString.max(128),
  platform: TrimmedNonEmptyString.max(32),
  arch: TrimmedNonEmptyString.max(32),
  version: TrimmedNonEmptyString.max(64),
});
export type RelayHostRequestReported = z.infer<typeof RelayHostRequestReported>;

/** Metadata the relay observed from the request's network. */
export const RelayHostRequestObserved = z.looseObject({
  country: z.string().nullable(),
  city: z.string().nullable(),
  asOrganization: z.string().nullable(),
});
export type RelayHostRequestObserved = z.infer<typeof RelayHostRequestObserved>;

export const RelayHostRequest = z.looseObject({
  requestId: RelayHostRequestId,
  status: RelayHostRequestStatus,
  environmentId: EnvironmentId,
  environmentPublicKey: TrimmedNonEmptyString,
  hostKeyThumbprint: TrimmedNonEmptyString,
  managedTunnelsEnabled: z.boolean(),
  reported: RelayHostRequestReported,
  observed: RelayHostRequestObserved.nullable(),
  createdAt: TrimmedNonEmptyString,
  lastSeenAt: TrimmedNonEmptyString,
  expiresAt: TrimmedNonEmptyString,
  decidedAt: TrimmedNonEmptyString.nullable(),
});
export type RelayHostRequest = z.infer<typeof RelayHostRequest>;
export const RelayListHostRequestsResponse = z.looseObject({ requests: z.array(RelayHostRequest) });
export type RelayListHostRequestsResponse = z.infer<typeof RelayListHostRequestsResponse>;

export const RelayApproveHostRequestPayload = z.looseObject({
  hostKeyThumbprint: TrimmedNonEmptyString,
});
export type RelayApproveHostRequestPayload = z.infer<typeof RelayApproveHostRequestPayload>;

const HostProofClaims = {
  iss: TrimmedNonEmptyString,
  aud: TrimmedNonEmptyString,
  sub: TrimmedNonEmptyString,
  jti: TrimmedNonEmptyString,
  iat: z.number().int(),
  exp: z.number().int(),
  environmentId: EnvironmentId,
  environmentPublicKey: TrimmedNonEmptyString,
};

export const RelayHostRequestCreateProofPayload = z.looseObject({
  ...HostProofClaims,
  action: z.literal("create"),
  address: TrimmedNonEmptyString.max(320),
  managedTunnelsEnabled: z.boolean(),
  reported: RelayHostRequestReported,
});
export type RelayHostRequestCreateProofPayload = z.infer<typeof RelayHostRequestCreateProofPayload>;

export const RelayHostRequestActionProofPayload = z.looseObject({
  ...HostProofClaims,
  action: z.enum(["poll", "cancel"]),
  requestId: RelayHostRequestId,
});
export type RelayHostRequestActionProofPayload = z.infer<typeof RelayHostRequestActionProofPayload>;

export const RelayHostRequestProofRequest = z.looseObject({ proof: TrimmedNonEmptyString });
export type RelayHostRequestProofRequest = z.infer<typeof RelayHostRequestProofRequest>;

export const RelayHostRequestHostView = z.looseObject({
  requestId: RelayHostRequestId,
  status: RelayHostRequestStatus,
  expiresAt: TrimmedNonEmptyString,
  /** The challenge for the one-time link, available while approved. */
  challenge: TrimmedNonEmptyString.nullable(),
});
export type RelayHostRequestHostView = z.infer<typeof RelayHostRequestHostView>;

const failure = { traceId: TrimmedNonEmptyString };
export const RelayHostRequestInvalidError = z.looseObject({
  ...failure,
  _tag: z.literal("RelayHostRequestInvalidError"),
  code: z.literal("host_request_invalid"),
  reason: forwardCompatibleLiteral(["invalid_proof", "invalid_address", "key_mismatch"]),
});
export type RelayHostRequestInvalidError = z.infer<typeof RelayHostRequestInvalidError>;
export const RelayHostRequestNotFoundError = z.looseObject({
  ...failure,
  _tag: z.literal("RelayHostRequestNotFoundError"),
  code: z.literal("host_request_not_found"),
});
export type RelayHostRequestNotFoundError = z.infer<typeof RelayHostRequestNotFoundError>;
export const RelayHostRequestConflictError = z.looseObject({
  ...failure,
  _tag: z.literal("RelayHostRequestConflictError"),
  code: z.literal("host_request_conflict"),
  status: RelayHostRequestStatus,
});
export type RelayHostRequestConflictError = z.infer<typeof RelayHostRequestConflictError>;
export const RelayHostRequestRateLimitedError = z.looseObject({
  ...failure,
  _tag: z.literal("RelayHostRequestRateLimitedError"),
  code: z.literal("host_request_rate_limited"),
});
export type RelayHostRequestRateLimitedError = z.infer<typeof RelayHostRequestRateLimitedError>;
export const RelayHostRequestError = z.discriminatedUnion("_tag", [
  RelayHostRequestInvalidError,
  RelayHostRequestNotFoundError,
  RelayHostRequestConflictError,
  RelayHostRequestRateLimitedError,
]);
export type RelayHostRequestError = z.infer<typeof RelayHostRequestError>;
