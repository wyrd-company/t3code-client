// ---
// relationships:
//   implements: library
// ---
/** Inputs and outputs of the `orchestration.*` RPC methods, and the thread stream items. */
import { z } from "zod";
import {
  CommandId,
  NonBlankString,
  IsoDateTime,
  MessageId,
  NodeId,
  NonNegativeInt,
  ProjectId,
  ThreadId,
  TrimmedNonEmptyString,
  TrimmedString,
  TurnItemId,
  forwardCompatibleLiteral,
  isUnknownVariant,
  taggedUnionWithUnknown,
} from "../common.ts";
import { ChatAttachmentInput } from "./attachments.ts";
import { OrchestrationV2DomainEvent } from "./events.ts";
import { OrchestrationMessageContext } from "./messageContext.ts";
import {
  ModelSelection,
  OrchestrationV2CreationSource,
  ProviderInteractionMode,
  RuntimeMode,
} from "./model.ts";
import { OrchestrationV2ThreadProjection } from "./projection.ts";
import { OrchestrationV2LaunchWorkspaceInput } from "./workspaceStrategy.ts";
import { OrchestrationV2ThreadShell } from "./shell.ts";
import { ThreadGroupInput } from "./thread.ts";
import { OrchestrationV2ThreadTextDelta, withThreadIdTable } from "./threadWire.ts";
export { OrchestrationV2ThreadTextDelta } from "./threadWire.ts";
import { OrchestrationV2TurnItem } from "./turnItems.ts";

export const OrchestrationV2SubscribeThreadInput = z.looseObject({
  threadId: ThreadId,
  /** Skip the initial snapshot and replay events after this sequence. */
  afterSequence: NonNegativeInt.optional(),
  /** The event-log ID that came with this replay cursor. */
  eventLogId: z.string().optional(),
  /** Requests a `synchronized` marker between catch-up and live delivery. */
  requestCompletionMarker: z.boolean().optional(),
  /** Allows the snapshot to be a bounded, pageable history window. */
  acceptBoundedSnapshot: z.boolean().optional(),
  acceptDeferredWork: z.boolean().optional(),
  acceptDeferredTurns: z.boolean().optional(),
  acceptDedupedBodies: z.boolean().optional(),
  acceptCompactIds: z.boolean().optional(),
  acceptTextDeltas: z.boolean().optional(),
  acceptCompactItemBodies: z.boolean().optional(),
  acceptPrunedOffWindowMessages: z.boolean().optional(),
  /** Allow a gap in a long newest turn when accepting a bounded snapshot. */
  acceptHistoryGap: z.boolean().optional(),
  /** Allows a bounded snapshot to omit turn items that repeat local visible rows. */
  acceptCompactTurnItems: z.boolean().optional(),
});
export type OrchestrationV2SubscribeThreadInput = z.infer<
  typeof OrchestrationV2SubscribeThreadInput
>;

const ThreadStreamBase = taggedUnionWithUnknown("kind", [
  z.looseObject({ kind: z.literal("synchronized"), eventLogId: z.string().optional() }),
  z.looseObject({
    kind: z.literal("snapshot"),
    snapshotSequence: NonNegativeInt,
    eventLogId: z.string().optional(),
    projection: OrchestrationV2ThreadProjection,
    historyCursor: TrimmedNonEmptyString.nullable().optional(),
    /** Pages within the newest turn. Use historyCursor to page before its prompt. */
    historyGapCursor: TrimmedNonEmptyString.optional(),
    /** Opaque token returned for linked subscriptions that opt in to snapshot reuse. */
    snapshotHash: z.string().optional(),
    hasMoreHistory: z.boolean().optional(),
    latestLocalTurnOrdinal: NonNegativeInt.nullable().optional(),
    turnItemsOmitLocalVisible: z.literal(true).optional(),
  }),
  z.looseObject({
    kind: z.literal("event"),
    sequence: NonNegativeInt,
    event: OrchestrationV2DomainEvent,
  }),
]).refine((item) => !isUnknownVariant<"kind">(item) || item.raw.kind !== "text-delta");

export const OrchestrationV2ThreadStreamItem = withThreadIdTable(
  z.union([OrchestrationV2ThreadTextDelta, ThreadStreamBase]),
  "stream",
);
export type OrchestrationV2ThreadStreamItem = z.infer<typeof OrchestrationV2ThreadStreamItem>;

export const OrchestrationV2DispatchCommandResult = z.looseObject({ sequence: NonNegativeInt });
export type OrchestrationV2DispatchCommandResult = z.infer<
  typeof OrchestrationV2DispatchCommandResult
>;
export const DispatchResult = OrchestrationV2DispatchCommandResult;
export type DispatchResult = OrchestrationV2DispatchCommandResult;

/** Requested records arrive beside the thread, with unrequested record arrays empty. */
export const OrchestrationV2GetThreadProjectionInput = z.looseObject({
  threadId: ThreadId,
  acceptPrunedOffWindowMessages: z.boolean().optional(),
  fields: z
    .array(
      z.enum([
        "runs",
        "attempts",
        "nodes",
        "subagents",
        "providerSessions",
        "providerThreads",
        "providerTurns",
        "runtimeRequests",
        "messages",
        "plans",
        "turnItems",
        "checkpointScopes",
        "checkpoints",
        "contextHandoffs",
        "contextTransfers",
      ]),
    )
    .optional(),
  subagentId: NodeId.optional(),
  omitCheckpointFiles: z.boolean().optional(),
});
export type OrchestrationV2GetThreadProjectionInput = z.infer<
  typeof OrchestrationV2GetThreadProjectionInput
>;

export const OrchestrationV2GetTurnItemInput = z.looseObject({
  threadId: ThreadId,
  itemId: TurnItemId,
  /** The item `updatedAt` the client last saw; only keys the client cache. */
  revision: z.string().optional(),
});
export type OrchestrationV2GetTurnItemInput = z.infer<typeof OrchestrationV2GetTurnItemInput>;
/** One persisted turn item with its full, size-bounded input and output. */
export const OrchestrationV2GetTurnItemResult = z.looseObject({
  item: OrchestrationV2TurnItem.nullable(),
});
export type OrchestrationV2GetTurnItemResult = z.infer<typeof OrchestrationV2GetTurnItemResult>;

export const OrchestrationV2ThreadLaunchInput = z.looseObject({
  commandId: CommandId,
  creationSource: OrchestrationV2CreationSource.optional(),
  threadId: ThreadId.optional(),
  reuseExistingThread: z.boolean().optional(),
  projectId: ProjectId,
  title: TrimmedNonEmptyString,
  generateTitle: z.boolean().optional(),
  modelSelection: ModelSelection,
  runtimeMode: RuntimeMode,
  interactionMode: ProviderInteractionMode,
  workspaceStrategy: OrchestrationV2LaunchWorkspaceInput,
  /** Applied to a newly launched thread when thread groups are enabled. */
  group: ThreadGroupInput.optional(),
  initialMessage: z
    .looseObject({
      messageId: MessageId.optional(),
      text: z.string(),
      context: OrchestrationMessageContext.optional(),
      attachments: z.array(ChatAttachmentInput),
    })
    .optional(),
});
export type OrchestrationV2ThreadLaunchInput = z.infer<typeof OrchestrationV2ThreadLaunchInput>;
export const OrchestrationV2ThreadLaunchResult = z.looseObject({
  threadId: ThreadId,
  projection: OrchestrationV2ThreadProjection,
  resumed: z.boolean(),
  /** The initial message's commit sequence. Older servers omit it. */
  sequence: NonNegativeInt.optional(),
});
export type OrchestrationV2ThreadLaunchResult = z.infer<typeof OrchestrationV2ThreadLaunchResult>;

export const TurnCountRange = z
  .looseObject({ fromTurnCount: NonNegativeInt, toTurnCount: NonNegativeInt })
  .refine(
    (v) => v.fromTurnCount <= v.toTurnCount,
    "fromTurnCount must be less than or equal to toTurnCount",
  );
export type TurnCountRange = z.infer<typeof TurnCountRange>;
export const OrchestrationGetTurnDiffInput = TurnCountRange.safeExtend({
  threadId: ThreadId,
  ignoreWhitespace: z.boolean().optional(),
});
export type OrchestrationGetTurnDiffInput = z.infer<typeof OrchestrationGetTurnDiffInput>;
/** One tracked repository's patch in a thread that reaches several. */
export const ThreadTurnRepositoryDiff = z.looseObject({
  name: TrimmedNonEmptyString,
  /** The project's tracked path; matches the checkpoint scope's `repositoryPath`. */
  repositoryPath: NonBlankString,
  /** The repository folder from the thread's cwd, `/`-separated; may start with `../`. */
  relativePath: z.string(),
  /** Paths are relative to the repository, as Git prints them. */
  diff: z.string(),
});
export type ThreadTurnRepositoryDiff = z.infer<typeof ThreadTurnRepositoryDiff>;
export const ThreadTurnDiff = TurnCountRange.safeExtend({
  threadId: ThreadId,
  /** The thread folder's own patch; empty when that folder is not a Git repository. */
  diff: z.string(),
  /** Tracked repositories that changed in the range. Absent when the thread has none. */
  repositories: z.array(ThreadTurnRepositoryDiff).optional(),
});
export type ThreadTurnDiff = z.infer<typeof ThreadTurnDiff>;
export const OrchestrationGetTurnDiffResult = ThreadTurnDiff;
export type OrchestrationGetTurnDiffResult = z.infer<typeof OrchestrationGetTurnDiffResult>;
export const OrchestrationGetFullThreadDiffInput = z.looseObject({
  threadId: ThreadId,
  toTurnCount: NonNegativeInt,
  ignoreWhitespace: z.boolean().optional(),
});
export type OrchestrationGetFullThreadDiffInput = z.infer<
  typeof OrchestrationGetFullThreadDiffInput
>;
export const OrchestrationGetFullThreadDiffResult = ThreadTurnDiff;
export type OrchestrationGetFullThreadDiffResult = z.infer<
  typeof OrchestrationGetFullThreadDiffResult
>;

export const OrchestrationSearchThreadsInput = z.looseObject({
  query: TrimmedString.min(2).max(200),
  limit: z.number().int().min(1).max(50).optional(),
  /**
   * The result also carries the rows of the best matching threads settled before this time.
   * Send this and the keys below only to servers that advertise `shellOlderSettled`.
   */
  olderSettledBefore: IsoDateTime.optional(),
  projectIds: z.array(ProjectId).optional(),
  /** The client's name for this environment, which the server's ranking also matches. */
  environmentLabel: z.string().optional(),
  /** Skips message search, for pickers that match titles only. */
  titlesOnly: z.boolean().optional(),
});
export type OrchestrationSearchThreadsInput = z.infer<typeof OrchestrationSearchThreadsInput>;
export const OrchestrationThreadSearchSource = forwardCompatibleLiteral(["user", "assistant"]);
export const OrchestrationThreadSearchMatch = z.looseObject({
  threadId: ThreadId,
  projectId: ProjectId,
  source: OrchestrationThreadSearchSource,
  snippet: z.string().max(240),
  messageCreatedAt: IsoDateTime.nullable(),
  /** How well the message matches. Older servers omit it. */
  quality: z.number().optional(),
  /** How many of the thread's newest messages match. Older servers omit it. */
  hits: z.number().int().optional(),
  /** The message the snippet is from. Older servers omit it. */
  messageId: MessageId.optional(),
});
export type OrchestrationThreadSearchMatch = z.infer<typeof OrchestrationThreadSearchMatch>;
export const OrchestrationSearchThreadsResult = z.looseObject({
  matches: z.array(OrchestrationThreadSearchMatch),
  snapshotSequence: NonNegativeInt.optional(),
  /** Rows of matching older settled threads, with `olderSettledBefore`. */
  threads: z.array(OrchestrationV2ThreadShell).optional(),
});
export type OrchestrationSearchThreadsResult = z.infer<typeof OrchestrationSearchThreadsResult>;

export const OrchestrationGetWorkflowScriptInput = z.looseObject({
  threadId: ThreadId,
  scriptPath: TrimmedNonEmptyString,
});
export type OrchestrationGetWorkflowScriptInput = z.infer<
  typeof OrchestrationGetWorkflowScriptInput
>;
export const OrchestrationGetWorkflowScriptResult = z.looseObject({
  scriptPath: TrimmedNonEmptyString,
  contents: z.string(),
  truncated: z.boolean(),
});
export type OrchestrationGetWorkflowScriptResult = z.infer<
  typeof OrchestrationGetWorkflowScriptResult
>;

/** Stops a workflow run by its coordinator subagent. */
export const OrchestrationV2StopWorkflowInput = z.looseObject({
  threadId: ThreadId,
  subagentId: NodeId,
});
export type OrchestrationV2StopWorkflowInput = z.infer<typeof OrchestrationV2StopWorkflowInput>;
