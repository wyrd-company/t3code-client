// ---
// relationships:
//   implements: library-wire
// ---
import { z } from "zod";

import { ThreadId, TrimmedNonEmptyString } from "../../schemas/common.ts";
import {
  ORCHESTRATION_PROTOCOL_HEADER,
  ORCHESTRATION_PROTOCOL_VERSION_TEXT,
} from "../../schemas/environment.ts";
import {
  OrchestrationV2ThreadBoundedSnapshot,
  OrchestrationV2ThreadDetailSnapshot,
  OrchestrationV2ThreadHistoryWirePage,
  OrchestrationV2ThreadTranscript,
} from "../../schemas/orchestration/projection.ts";
import {
  OrchestrationV2ShellHttpSnapshot,
  OrchestrationV2ShellResumeAnswer,
} from "../../schemas/orchestration/shellHttp.ts";
import { conditionalResponse } from "../conditional.ts";
import { defineRoute } from "../spec.ts";

const headers = { [ORCHESTRATION_PROTOCOL_HEADER]: ORCHESTRATION_PROTOCOL_VERSION_TEXT };

/** The server enables a query option only when its value is `"1"`. */
const Flag = z.literal("1").optional();

/** A cursor the server reads as a non-negative integer. */
const Cursor = z.union([z.number().int().nonnegative(), z.string().regex(/^\d+$/)]);

const BoundedQuery = z
  .strictObject({
    deferWork: Flag,
    deferTurns: Flag,
    compactTurnItems: Flag,
    dedupeBodies: Flag,
    compactIds: Flag,
    compactItemBodies: Flag,
    pruneOffWindowMessages: Flag,
    historyGap: Flag,
  })
  .optional();

const ThreadParams = z.strictObject({ threadId: ThreadId });

const common = { method: "GET", auth: "required", scope: "orchestration:read", headers } as const;

export const orchestrationRoutes = {
  "orchestration.shellSnapshot": defineRoute({
    ...common,
    path: "/api/orchestration/shell",
    input: z
      .strictObject({
        query: z
          .strictObject({
            omitIdleSubagents: Flag,
            omitOlderSettled: Flag,
            compactShell: Flag,
            compactIds: Flag,
          })
          .optional(),
      })
      .optional(),
    success: OrchestrationV2ShellHttpSnapshot,
  }),
  /**
   * The same route with `resumeFrom`, the cursor of rows the client holds, loaded with the same
   * omissions. The answer is `{ resumable: true }` when the socket can replay from that cursor:
   * keep the rows and subscribe with `afterSequence` and `knownProjectIdentities`. Otherwise
   * it is a snapshot.
   */
  "orchestration.shellSnapshotResume": defineRoute({
    ...common,
    path: "/api/orchestration/shell",
    input: z.strictObject({
      query: z.strictObject({
        omitIdleSubagents: Flag,
        omitOlderSettled: Flag,
        resumeFrom: Cursor,
        eventLogId: z.string().optional(),
        compactShell: Flag,
        compactIds: Flag,
      }),
    }),
    success: OrchestrationV2ShellResumeAnswer,
  }),
  "orchestration.threadSnapshot": defineRoute({
    ...common,
    path: "/api/orchestration/threads/:threadId",
    input: z.strictObject({ params: ThreadParams }),
    success: OrchestrationV2ThreadDetailSnapshot,
  }),
  "orchestration.threadTranscript": defineRoute({
    ...common,
    path: "/api/orchestration/threads/:threadId/transcript",
    input: z.strictObject({ params: ThreadParams }),
    success: OrchestrationV2ThreadTranscript,
  }),
  /**
   * With `compactTurnItems`, restore the turn items with
   * `boundedSnapshotProjection`. With `dedupeBodies` or `compactItemBodies`,
   * inspect the omission markers before using a body.
   * Set `historyGap: "1"` if the client can display a gap in a long newest turn and page it
   * separately using `historyGapCursor`.
   */
  "orchestration.threadBoundedSnapshot": defineRoute({
    ...common,
    path: "/api/orchestration/threads/:threadId/bounded",
    input: z.strictObject({
      params: ThreadParams,
      query: BoundedQuery,
    }),
    success: OrchestrationV2ThreadBoundedSnapshot,
  }),
  /** Reuse a cached bounded snapshot when the reply is 304. Requires orchestration:read. */
  "orchestration.threadBoundedSnapshotConditional": defineRoute({
    ...common,
    path: "/api/orchestration/threads/:threadId/bounded",
    input: z.strictObject({
      params: ThreadParams,
      query: BoundedQuery,
      headers: z.strictObject({ "if-none-match": z.string().optional() }).optional(),
    }),
    success: conditionalResponse(OrchestrationV2ThreadBoundedSnapshot),
    conditionalResponse: true,
  }),
  "orchestration.threadHistoryPage": defineRoute({
    ...common,
    path: "/api/orchestration/threads/:threadId/history",
    input: z.strictObject({
      params: ThreadParams,
      query: z.strictObject({
        cursor: TrimmedNonEmptyString,
        throughEntryId: TrimmedNonEmptyString.optional(),
        throughStart: Flag,
        view: z.enum(["conversation", "activity", "work"]).optional(),
        deferWork: Flag,
        detach: Flag,
        deferTurns: Flag,
        dedupeBodies: Flag,
        compactIds: Flag,
        compactItemBodies: Flag,
      }),
    }),
    success: OrchestrationV2ThreadHistoryWirePage,
  }),
};
