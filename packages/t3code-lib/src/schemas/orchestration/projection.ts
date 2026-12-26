// ---
// relationships:
//   implements: library
// ---
/** One thread's full state as the server projects it, and the snapshot shapes that carry it. */
import { z } from "zod";
import {
  IsoDateTime,
  NonNegativeInt,
  ThreadId,
  TrimmedNonEmptyString,
  knownMembersArray,
} from "../common.ts";
import { OrchestrationV2ContextHandoff, OrchestrationV2ContextTransfer } from "./context.ts";
import { OrchestrationV2ConversationMessage, OrchestrationV2PlanArtifact } from "./messages.ts";
import {
  OrchestrationV2ProviderSession,
  OrchestrationV2ProviderThread,
  OrchestrationV2ProviderTurn,
  OrchestrationV2RuntimeRequest,
} from "./providerState.ts";
import {
  OrchestrationV2Checkpoint,
  OrchestrationV2CheckpointScope,
  OrchestrationV2ExecutionNode,
  OrchestrationV2Run,
  OrchestrationV2RunAttempt,
  OrchestrationV2Subagent,
} from "./runs.ts";
import { withThreadIdTable } from "./threadWire.ts";
import { OrchestrationV2AppThread } from "./thread.ts";
import { OrchestrationV2ProjectedTurnItems, OrchestrationV2TurnItems } from "./turnItems.ts";

export const OrchestrationV2ThreadProjection = z.looseObject({
  thread: OrchestrationV2AppThread,
  runs: z.array(OrchestrationV2Run),
  attempts: z.array(OrchestrationV2RunAttempt),
  nodes: z.array(OrchestrationV2ExecutionNode),
  subagents: z.array(OrchestrationV2Subagent),
  providerSessions: z.array(OrchestrationV2ProviderSession),
  providerThreads: z.array(OrchestrationV2ProviderThread),
  providerTurns: z.array(OrchestrationV2ProviderTurn),
  runtimeRequests: z.array(OrchestrationV2RuntimeRequest),
  messages: z.array(OrchestrationV2ConversationMessage),
  plans: knownMembersArray(OrchestrationV2PlanArtifact),
  turnItems: OrchestrationV2TurnItems,
  checkpointScopes: z.array(OrchestrationV2CheckpointScope),
  checkpoints: z.array(OrchestrationV2Checkpoint),
  contextHandoffs: z.array(OrchestrationV2ContextHandoff),
  contextTransfers: z.array(OrchestrationV2ContextTransfer),
  /** The timeline as the server last ordered it; events update `turnItems`, not this. */
  visibleTurnItems: OrchestrationV2ProjectedTurnItems,
  updatedAt: IsoDateTime,
});
export type OrchestrationV2ThreadProjection = z.infer<typeof OrchestrationV2ThreadProjection>;

/** Progressive-history fields: present on bounded snapshots, absent on full ones. */
const historyWindowFields = {
  historyGapCursor: TrimmedNonEmptyString.optional(),
  historyCursor: TrimmedNonEmptyString.nullable().optional(),
  hasMoreHistory: z.boolean().optional(),
  latestLocalTurnOrdinal: NonNegativeInt.nullable().optional(),
  /** `projection.turnItems` omits the local visible rows' items; see `boundedSnapshotProjection`. */
  turnItemsOmitLocalVisible: z.literal(true).optional(),
} as const;

export const OrchestrationV2ThreadDetailSnapshot = z.looseObject({
  snapshotSequence: NonNegativeInt,
  eventLogId: z.string().optional(),
  projection: OrchestrationV2ThreadProjection,
  ...historyWindowFields,
});
export type OrchestrationV2ThreadDetailSnapshot = z.infer<
  typeof OrchestrationV2ThreadDetailSnapshot
>;

/** A bounded cold open: full control-plane arrays with a recent window of timeline rows. */
export const OrchestrationV2ThreadBoundedSnapshot = withThreadIdTable(
  z.looseObject({
    snapshotSequence: NonNegativeInt,
    eventLogId: z.string().optional(),
    projection: OrchestrationV2ThreadProjection,
    historyGapCursor: TrimmedNonEmptyString.optional(),
    historyCursor: TrimmedNonEmptyString.nullable(),
    hasMoreHistory: z.boolean(),
    latestLocalTurnOrdinal: NonNegativeInt.nullable(),
    turnItemsOmitLocalVisible: z.literal(true).optional(),
  }),
  "projection",
);
export type OrchestrationV2ThreadBoundedSnapshot = z.infer<
  typeof OrchestrationV2ThreadBoundedSnapshot
>;

/** An older timeline page for progressive history. Rows are chronological. */
export const OrchestrationV2ThreadHistoryPage = z.looseObject({
  deferredTurn: z.literal(true).optional(),
  messages: z.array(OrchestrationV2ConversationMessage).optional(),
  detached: z.literal(true).optional(),
  hasEarlierUserMessage: z.literal(true).optional(),
  subagents: z.array(OrchestrationV2Subagent).optional(),
  snapshotSequence: NonNegativeInt,
  items: OrchestrationV2ProjectedTurnItems,
  nextCursor: TrimmedNonEmptyString.nullable(),
  hasMoreHistory: z.boolean(),
});
export const OrchestrationV2ThreadHistoryWirePage = withThreadIdTable(
  OrchestrationV2ThreadHistoryPage,
  "root",
);
export type OrchestrationV2ThreadHistoryPage = z.infer<typeof OrchestrationV2ThreadHistoryPage>;

/** The thread's visible timeline in one read, for handing a conversation to another reader. */
export const OrchestrationV2ThreadTranscript = z.looseObject({
  threadId: ThreadId,
  title: z.string(),
  updatedAt: IsoDateTime,
  items: OrchestrationV2ProjectedTurnItems,
});
export type OrchestrationV2ThreadTranscript = z.infer<typeof OrchestrationV2ThreadTranscript>;
