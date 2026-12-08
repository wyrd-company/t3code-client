import { z } from "zod";
import { EnvironmentId, ThreadId } from "../../schemas/common.ts";
import {
  RelayAgentActivityPublishRequest,
  RelayEnvironmentLinkResponse,
  RelayHostRequestLinkRequest,
  RelayPublishResponse,
} from "../../schemas/relay.ts";
import {
  RelayApproveHostRequestPayload,
  RelayHostRequest,
  RelayHostRequestHostView,
  RelayHostRequestId,
  RelayHostRequestProofRequest,
  RelayListHostRequestsResponse,
} from "../../schemas/relayHostRequests.ts";
import { defineRoute } from "../spec.ts";

const accountRequests = "/v1/client/host-requests";
const hostRequests = "/v1/host-requests";
const bearer = z.strictObject({ authorization: z.string().regex(/^Bearer \S+$/u) });
const params = z.strictObject({ requestId: RelayHostRequestId });
const relay = { auth: "none", signedPath: true } as const;
const post = { ...relay, method: "POST" } as const;
const hostAction = (action: "poll" | "cancel") =>
  defineRoute({
    ...post,
    path: `${hostRequests}/:requestId/${action}`,
    input: z.strictObject({ params, body: RelayHostRequestProofRequest }),
    success: RelayHostRequestHostView,
  });

export const relayRoutes = {
  /** Lists requests in this T3 Connect account. Requires the account bearer. */
  "relay.listHostRequests": defineRoute({
    ...relay,
    method: "GET",
    path: accountRequests,
    input: z.strictObject({ headers: bearer }),
    success: RelayListHostRequestsResponse,
  }),
  /** Approves the exact host key and lets that host claim the link once. Requires the account bearer. */
  "relay.approveHostRequest": defineRoute({
    ...post,
    path: `${accountRequests}/:requestId/approve`,
    input: z.strictObject({ params, headers: bearer, body: RelayApproveHostRequestPayload }),
    success: RelayHostRequest,
  }),
  /** Rejects a pending enrollment. Requires the account bearer. */
  "relay.rejectHostRequest": defineRoute({
    ...post,
    path: `${accountRequests}/:requestId/reject`,
    input: z.strictObject({ params, headers: bearer }),
    success: RelayHostRequest,
  }),
  /** Creates an enrollment for the named account. Requires a signed host create proof. */
  "relay.createHostRequest": defineRoute({
    ...post,
    path: hostRequests,
    input: z.strictObject({ body: RelayHostRequestProofRequest }),
    success: RelayHostRequestHostView,
  }),
  /** Reads an enrollment and its challenge when approved. Requires a signed host poll proof. */
  "relay.pollHostRequest": hostAction("poll"),
  /** Cancels enrollment. Requires a signed host cancel proof. */
  "relay.cancelHostRequest": hostAction("cancel"),
  /** Consumes approval and its signed challenge to link the host and issue an environment credential. */
  "relay.linkHostRequest": defineRoute({
    ...post,
    path: `${hostRequests}/:requestId/link`,
    input: z.strictObject({ params, body: RelayHostRequestLinkRequest }),
    success: RelayEnvironmentLinkResponse,
  }),
  /** Publishes or clears activity, which may notify devices. Requires an environment bearer and signed activity proof. */
  "relay.publishAgentActivity": defineRoute({
    ...post,
    path: "/v1/environments/:environmentId/threads/:threadId/agent-activity",
    input: z.strictObject({
      params: z.strictObject({ environmentId: EnvironmentId, threadId: ThreadId }),
      headers: bearer,
      body: RelayAgentActivityPublishRequest,
    }),
    success: RelayPublishResponse,
  }),
};
