import { z } from "zod";
import {
  EnvironmentId,
  PositiveInt,
  ThreadId,
  TrimmedNonEmptyString,
  forwardCompatibleLiteral,
} from "./common.ts";
import { ExecutionEnvironmentDescriptor } from "./environment.ts";
import {
  RelayEnvironmentConfigRequest,
  RelayEnvironmentLinkProof,
  RelayLinkProofRequest,
} from "./cloudLink.ts";

export const RelayEnvironmentLinkResponse = z.looseObject({
  ok: z.boolean(),
  cloudUserId: TrimmedNonEmptyString,
  environmentId: EnvironmentId,
  endpoint: RelayLinkProofRequest.shape.endpoint,
  endpointRuntime: RelayEnvironmentConfigRequest.shape.endpointRuntime,
  relayIssuer: TrimmedNonEmptyString,
  environmentCredential: TrimmedNonEmptyString,
  cloudMintPublicKey: TrimmedNonEmptyString,
});
export type RelayEnvironmentLinkResponse = z.infer<typeof RelayEnvironmentLinkResponse>;

export const RelayEnvironmentLinkProofPayload = z.looseObject({
  iss: TrimmedNonEmptyString,
  aud: TrimmedNonEmptyString,
  sub: TrimmedNonEmptyString,
  jti: TrimmedNonEmptyString,
  iat: z.number().int(),
  exp: z.number().int(),
  challenge: TrimmedNonEmptyString,
  descriptor: ExecutionEnvironmentDescriptor,
  environmentId: EnvironmentId,
  environmentPublicKey: TrimmedNonEmptyString,
  endpoint: RelayLinkProofRequest.shape.endpoint,
  origin: RelayLinkProofRequest.shape.origin,
  scopes: z.array(z.enum(["agent_activity_notifications", "managed_tunnels"])),
  /** JOSE algorithms the environment can pin. An older environment omits the list and pins EdDSA. */
  mintKeyAlgorithms: z.array(TrimmedNonEmptyString).optional(),
});
export type RelayEnvironmentLinkProofPayload = z.infer<typeof RelayEnvironmentLinkProofPayload>;
export const RelayHostRequestLinkRequest = z.looseObject({ proof: RelayEnvironmentLinkProof });
export type RelayHostRequestLinkRequest = z.infer<typeof RelayHostRequestLinkRequest>;

export const RelayAgentActivityState = z.looseObject({
  environmentId: EnvironmentId,
  threadId: ThreadId,
  projectTitle: TrimmedNonEmptyString,
  threadTitle: TrimmedNonEmptyString,
  phase: z.enum([
    "starting",
    "running",
    "waiting_for_approval",
    "waiting_for_input",
    "completed",
    "failed",
    "stale",
  ]),
  headline: TrimmedNonEmptyString,
  detail: TrimmedNonEmptyString.optional(),
  modelTitle: TrimmedNonEmptyString,
  updatedAt: TrimmedNonEmptyString,
  deepLink: TrimmedNonEmptyString,
});
export type RelayAgentActivityState = z.infer<typeof RelayAgentActivityState>;
export const RelayAgentActivityPublishRequest = z.looseObject({
  state: RelayAgentActivityState.nullable(),
  proof: TrimmedNonEmptyString,
});
export type RelayAgentActivityPublishRequest = z.infer<typeof RelayAgentActivityPublishRequest>;
export const RelayPublishResponse = z.looseObject({
  ok: z.boolean(),
  deliveries: z.array(
    z.looseObject({
      deviceId: TrimmedNonEmptyString,
      kind: forwardCompatibleLiteral([
        "live_activity_start",
        "live_activity_update",
        "live_activity_end",
        "push_notification",
      ]),
      ok: z.boolean(),
      queued: z.boolean().optional(),
      apnsStatus: z.number().nullable(),
      apnsReason: z.string().nullable(),
      apnsId: z.string().nullable(),
    }),
  ),
});
export type RelayPublishResponse = z.infer<typeof RelayPublishResponse>;
export const RelayAgentActivityPublishRateLimitedError = z.looseObject({
  _tag: z.literal("RelayAgentActivityPublishRateLimitedError"),
  code: z.literal("agent_activity_publish_rate_limited"),
  retryAfterSeconds: PositiveInt,
  traceId: TrimmedNonEmptyString,
});
export type RelayAgentActivityPublishRateLimitedError = z.infer<
  typeof RelayAgentActivityPublishRateLimitedError
>;
