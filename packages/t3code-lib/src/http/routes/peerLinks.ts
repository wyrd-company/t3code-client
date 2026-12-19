import { z } from "zod";
import { ThreadId, TrimmedNonEmptyString, TurnItemId } from "../../schemas/common.ts";
import { OrchestrationV2ThreadHistoryWirePage } from "../../schemas/orchestration/projection.ts";
import {
  OrchestrationV2GetTurnItemResult,
  OrchestrationV2ThreadStreamItem,
} from "../../schemas/orchestration/stream.ts";
import { PeerLinkSnapshotHash } from "../../schemas/peerLink.ts";
import { defineEventStreamRoute, defineRoute } from "../spec.ts";

const linkedRead = { method: "GET", auth: "none", signedPath: true } as const;
const LinkAuthorization = z.strictObject({ authorization: z.string().regex(/^Bearer \S+$/u) });
const CompactIds = z.literal("1").optional();

export const peerLinkRoutes = {
  /**
   * Use the owner's link bearer and omit Origin. A matching `ifSnapshotMatches` hash for the
   * same encoding options yields `synchronized` in place of the snapshot.
   */
  "peerLinks.threadStream": defineEventStreamRoute({
    ...linkedRead,
    path: "/api/links/thread/stream",
    input: z.strictObject({
      headers: LinkAuthorization,
      query: z.strictObject({
        thread: ThreadId,
        compactTurnItems: z.literal("1").optional(),
        dedupeBodies: z.literal("1").optional(),
        compactIds: CompactIds,
        ifSnapshotMatches: PeerLinkSnapshotHash.optional(),
        textDeltas: z.literal("1").optional(),
        compactItemBodies: z.literal("1").optional(),
      }),
    }),
    success: OrchestrationV2ThreadStreamItem,
  }),
  /** Use the owner's link bearer and the opaque cursor from the stream. */
  "peerLinks.threadHistory": defineRoute({
    ...linkedRead,
    path: "/api/links/thread/history",
    input: z.strictObject({
      headers: LinkAuthorization,
      query: z.strictObject({
        thread: ThreadId,
        cursor: TrimmedNonEmptyString,
        compactIds: CompactIds,
      }),
    }),
    success: OrchestrationV2ThreadHistoryWirePage,
  }),
  /** Read a full item body using the owner's link bearer. */
  "peerLinks.threadItem": defineRoute({
    ...linkedRead,
    path: "/api/links/thread/item",
    input: z.strictObject({
      headers: LinkAuthorization,
      query: z.strictObject({ thread: ThreadId, item: TurnItemId }),
    }),
    success: OrchestrationV2GetTurnItemResult,
  }),
};
