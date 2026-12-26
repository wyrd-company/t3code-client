// ---
// relationships:
//   implements: library
// ---
/** The lightweight cross-thread view: project and thread shells, their snapshot, and its stream. */
import { ThreadIssueLink } from "../threadIssues.ts";
import { z } from "zod";
import { ThreadToolOverrides } from "../agentTools.ts";
import { OrchestrationV2ThreadHandoff } from "./threadHandoff.ts";
import {
  CommandId,
  GitRefName,
  IsoDateTime,
  MessageId,
  NonBlankString,
  NonNegativeInt,
  PositiveInt,
  ProjectId,
  ProviderInstanceId,
  ProviderThreadId,
  RunId,
  RuntimeRequestId,
  ThreadId,
  TrimmedNonEmptyString,
  forwardCompatibleLiteral,
  taggedUnionWithUnknown,
} from "../common.ts";
import {
  ModelSelection,
  OrchestrationV2CreationFields,
  OrchestrationV2ThreadHistoryOrigin,
  ProviderInteractionMode,
  RuntimeMode,
} from "./model.ts";
import { OrchestrationV2MessageRole } from "./messages.ts";
import {
  OrchestrationV2PendingBackgroundTask,
  OrchestrationV2ProviderGoal,
  OrchestrationV2RuntimeRequestKind,
} from "./providerState.ts";
import { ThreadLinkedPullRequest, ThreadPullRequestLink } from "./pullRequest.ts";
import {
  OrchestrationV2DelegatedFrom,
  OrchestrationV2LinkOrigin,
  OrchestrationV2WorkflowOrigin,
} from "./threadLink.ts";
import { StoredThreadTags } from "./threadTags.ts";
import {
  OrchestrationV2AppThreadLineage,
  OrchestrationV2LenientThreadOpens,
  OrchestrationV2LimitRecovery,
  LastThreadTitleRegeneration,
  OrchestrationV2ThreadForkedFrom,
  ThreadTitleRegeneration,
  ThreadGroup,
} from "./thread.ts";
import { OrchestrationProjectShell } from "./shellProject.ts";
export { OrchestrationProjectShell } from "./shellProject.ts";
import { CompactShellOptions, withShellWire } from "./shellWire.ts";
import { OrchestrationV2ProviderFailureClass } from "./turnItemParts.ts";

/** `idle` when the thread has no run; otherwise the latest run's status. */
export const OrchestrationV2ShellThreadStatus = forwardCompatibleLiteral([
  "idle",
  "preparing",
  "queued",
  "starting",
  "running",
  "waiting",
  "completed",
  "interrupted",
  "failed",
  "cancelled",
  "rolled_back",
]);
export type OrchestrationV2ShellThreadStatus = z.infer<typeof OrchestrationV2ShellThreadStatus>;

export const OrchestrationV2PendingRuntimeRequestSummary = z.looseObject({
  id: RuntimeRequestId,
  kind: OrchestrationV2RuntimeRequestKind,
  createdAt: IsoDateTime,
  /** False for async questions the run keeps working past; older servers can omit it. */
  blocking: z.boolean().optional(),
  /** Secret and link cards: only the user answers them, never a coordinating agent. */
  userOnly: z.boolean().optional(),
});
export type OrchestrationV2PendingRuntimeRequestSummary = z.infer<
  typeof OrchestrationV2PendingRuntimeRequestSummary
>;
export const OrchestrationV2LatestVisibleMessageSummary = z.looseObject({
  id: MessageId,
  role: OrchestrationV2MessageRole,
  text: z.string(),
  updatedAt: IsoDateTime,
});
export type OrchestrationV2LatestVisibleMessageSummary = z.infer<
  typeof OrchestrationV2LatestVisibleMessageSummary
>;

export const OrchestrationV2ThreadShell = z.looseObject({
  group: ThreadGroup.nullable().optional(),
  ...OrchestrationV2CreationFields,
  id: ThreadId,
  projectId: ProjectId,
  title: z.string(),
  providerInstanceId: ProviderInstanceId,
  modelSelection: ModelSelection,
  runtimeMode: RuntimeMode,
  interactionMode: ProviderInteractionMode,
  branch: GitRefName.nullable(),
  worktreePath: NonBlankString.nullable(),
  linkedPullRequest: ThreadLinkedPullRequest.nullable().optional(),
  pullRequests: z.array(ThreadPullRequestLink).optional(),
  branchPullRequest: ThreadLinkedPullRequest.nullable().optional(),
  issues: z.array(ThreadIssueLink).optional(),
  lineage: OrchestrationV2AppThreadLineage,
  forkedFrom: OrchestrationV2ThreadForkedFrom.nullable(),
  activeProviderThreadId: ProviderThreadId.nullable(),
  historyOrigin: OrchestrationV2ThreadHistoryOrigin.optional(),
  linkOrigin: OrchestrationV2LinkOrigin.optional(),
  handoff: OrchestrationV2ThreadHandoff.optional(),
  toolOverrides: ThreadToolOverrides.optional(),
  delegatedFrom: OrchestrationV2DelegatedFrom.optional(),
  workflowRun: OrchestrationV2WorkflowOrigin.optional(),
  opens: OrchestrationV2LenientThreadOpens.optional(),
  latestRunId: RunId.nullable(),
  latestRunRequestedAt: IsoDateTime.nullable().optional(),
  latestRunStartedAt: IsoDateTime.nullable().optional(),
  latestRunCompletedAt: IsoDateTime.nullable().optional(),
  latestRunStopRequested: z.boolean().optional(),
  /** The latest run answers a background-work progress wake, like a Monitor line, not a terminal one. Absent from older servers. */
  latestRunBackgroundWake: z.boolean().optional(),
  latestRunQuiet: z.boolean().optional(),
  /** A run, including held queued work, prevents a user-started handoff. */
  handoffBlocked: z.literal(true).optional(),
  activeRunId: RunId.nullable(),
  activityRunStartedAt: IsoDateTime.nullable().optional(),
  activityRunStatus: forwardCompatibleLiteral(["preparing", "starting", "running", "waiting"])
    .nullable()
    .optional(),
  blockedOnThreadWait: z.boolean().optional(),
  status: OrchestrationV2ShellThreadStatus,
  lastError: z.string().nullable().optional(),
  lastErrorClass: OrchestrationV2ProviderFailureClass.nullable().optional(),
  lastErrorCode: z.string().nullable().optional(),
  usageLimitResetAt: IsoDateTime.nullable().optional(),
  pendingRuntimeRequest: OrchestrationV2PendingRuntimeRequestSummary.nullable(),
  /** Guest messages waiting for the owner to send or dismiss. */
  pendingGuestMessageCount: NonNegativeInt.optional(),
  latestVisibleMessage: OrchestrationV2LatestVisibleMessageSummary.nullable(),
  latestUserMessageAt: IsoDateTime.nullable(),
  latestUserAuthoredMessageAt: IsoDateTime.nullable().optional(),
  hasActionableProposedPlan: z.boolean(),
  pendingBackgroundTasks: z.array(OrchestrationV2PendingBackgroundTask).default([]),
  /** An omitted count can mean zero or a server that does not report it. */
  runningSubagentCount: NonNegativeInt.optional(),
  providerInstanceHistory: z.array(ProviderInstanceId).default([]),
  goal: OrchestrationV2ProviderGoal.nullable().optional(),
  itemCount: NonNegativeInt,
  visibleItemCount: NonNegativeInt,
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
  archivedAt: IsoDateTime.nullable(),
  settledOverride: forwardCompatibleLiteral(["settled", "active"]).nullable(),
  settledAt: IsoDateTime.nullable(),
  unsettledAt: IsoDateTime.nullable().optional(),
  snoozedUntil: IsoDateTime.nullable().optional(),
  snoozedAt: IsoDateTime.nullable().optional(),
  /** Manual wakes restart inactivity without changing the sidebar's sort position. */
  lastSnoozeWakeAt: IsoDateTime.nullable().optional(),
  limitRecovery: OrchestrationV2LimitRecovery.nullable().optional(),
  pinnedAt: IsoDateTime.nullable().optional(),
  autoSettleDisabledAt: IsoDateTime.nullable().optional(),
  pinOrderKey: TrimmedNonEmptyString.nullable().optional(),
  activeOrderKey: TrimmedNonEmptyString.nullable().optional(),
  activeOrderAt: IsoDateTime.nullable().optional(),
  /** Absent on threads written before tags existed; read as empty. */
  tags: StoredThreadTags.optional(),
  lastVisitedAt: IsoDateTime.nullable().optional(),
  titleRegeneration: ThreadTitleRegeneration.nullable().optional(),
  lastTitleRegeneration: LastThreadTitleRegeneration.nullable().optional(),
  deletedAt: IsoDateTime.nullable(),
});
export type OrchestrationV2ThreadShell = z.infer<typeof OrchestrationV2ThreadShell>;

export const OrchestrationV2OlderSettledCount = z.looseObject({
  projectId: ProjectId,
  count: NonNegativeInt,
});
export type OrchestrationV2OlderSettledCount = z.infer<typeof OrchestrationV2OlderSettledCount>;

/**
 * Snapshots that leave out older settled threads name the cut and count them per project.
 * `asOfSequence` is the snapshot's own sequence: the counts are exact until a later change.
 */
export const OrchestrationV2OlderSettledThreads = z.looseObject({
  before: IsoDateTime,
  asOfSequence: NonNegativeInt,
  counts: z.array(OrchestrationV2OlderSettledCount),
});
export type OrchestrationV2OlderSettledThreads = z.infer<typeof OrchestrationV2OlderSettledThreads>;

export const OrchestrationV2ThreadShellSnapshot = z.looseObject({
  schemaVersion: PositiveInt,
  snapshotSequence: NonNegativeInt,
  threads: z.array(OrchestrationV2ThreadShell),
  archivedThreads: z.array(OrchestrationV2ThreadShell),
});
export const OrchestrationV2ShellSnapshot = z.looseObject({
  ...OrchestrationV2ThreadShellSnapshot.shape,
  eventLogId: z.string().optional(),
  projects: z.array(OrchestrationProjectShell),
  olderSettled: OrchestrationV2OlderSettledThreads.optional(),
});
export type OrchestrationV2ShellSnapshot = z.infer<typeof OrchestrationV2ShellSnapshot>;

/** Changed fields on an already cached shell row. Missing fields retain their previous values. */
export const OrchestrationV2ThreadShellPatch = OrchestrationV2ThreadShell.omit({ id: true })
  .partial()
  .extend({
    pendingBackgroundTasks: z.array(OrchestrationV2PendingBackgroundTask).optional(),
    providerInstanceHistory: z.array(ProviderInstanceId).optional(),
  });
export type OrchestrationV2ThreadShellPatch = z.infer<typeof OrchestrationV2ThreadShellPatch>;

export const OrchestrationV2ShellStreamItem = withShellWire(
  taggedUnionWithUnknown("kind", [
    z.looseObject({
      kind: z.literal("synchronized"),
      eventLogId: z.string().optional(),
      /** The last verified replay sequence, including changes filtered out of the stream. */
      throughSequence: NonNegativeInt.optional(),
    }),
    /**
     * The only item of a resume the server cannot replay when the client asked for
     * `httpSnapshotFallback`: load the HTTP snapshot and subscribe again from its cursor.
     */
    z.looseObject({ kind: z.literal("snapshot-required") }),
    z.looseObject({ kind: z.literal("cursor"), sequence: NonNegativeInt }),
    z.looseObject({
      kind: z.literal("thread.patched"),
      sequence: NonNegativeInt,
      location: forwardCompatibleLiteral(["active", "archive"]),
      threadId: ThreadId,
      patch: OrchestrationV2ThreadShellPatch,
    }),
    z.looseObject({
      kind: z.literal("snapshot"),
      snapshot: OrchestrationV2ShellSnapshot,
      resolvedRepositoryIdentityRoots: z.array(z.string()).optional(),
    }),
    z.looseObject({
      kind: z.literal("project.updated"),
      sequence: NonNegativeInt,
      project: OrchestrationProjectShell,
    }),
    z.looseObject({
      kind: z.literal("project.removed"),
      sequence: NonNegativeInt,
      projectId: ProjectId,
    }),
    z.looseObject({
      kind: z.literal("thread.updated"),
      sequence: NonNegativeInt,
      location: forwardCompatibleLiteral(["active", "archive"]),
      thread: OrchestrationV2ThreadShell,
    }),
    z.looseObject({
      kind: z.literal("thread.removed"),
      sequence: NonNegativeInt,
      location: forwardCompatibleLiteral(["active", "archive"]),
      threadId: ThreadId,
    }),
  ]),
  "stream",
);
export type OrchestrationV2ShellStreamItem = z.infer<typeof OrchestrationV2ShellStreamItem>;

export const OrchestrationV2SubscribeShellInput = z.looseObject({
  ...CompactShellOptions,
  /** Receive cursor heartbeats and sparse thread patches. */
  acceptShellDeltas: z.boolean().optional(),
  /** Skip the initial snapshot and replay shell events after this sequence. */
  afterSequence: NonNegativeInt.optional(),
  /** The event-log ID that came with this replay cursor. */
  eventLogId: z.string().optional(),
  /** Requests a `synchronized` marker between catch-up and live delivery. */
  /**
   * With `afterSequence`, a gap the server cannot replay answers `snapshot-required`
   * instead of a socket snapshot.
   */
  httpSnapshotFallback: z.literal(true).optional(),
  /**
   * The `projectIdentities` of the HTTP snapshot whose cursor is `afterSequence`, when nothing
   * changed since. A resume that still has the same identities does not resend them.
   */
  knownProjectIdentities: z.string().optional(),
  requestCompletionMarker: z.boolean().optional(),
  /**
   * Snapshots leave out idle subagent children; read them with `orchestration.getThreadFamily`.
   * Send only to servers that advertise `shellThreadFamilies`.
   */
  omitIdleSubagents: z.boolean().optional(),
  /**
   * Snapshots leave out older settled threads and count them in `olderSettled`; read them with
   * `orchestration.getOlderSettledThreads`. Send only to servers that advertise `shellOlderSettled`.
   */
  omitOlderSettled: z.boolean().optional(),
});
export type OrchestrationV2SubscribeShellInput = z.infer<typeof OrchestrationV2SubscribeShellInput>;

export const OrchestrationV2GetArchivedShellSnapshotInput = z.looseObject(CompactShellOptions);
export type OrchestrationV2GetArchivedShellSnapshotInput = z.infer<
  typeof OrchestrationV2GetArchivedShellSnapshotInput
>;

export const OrchestrationV2ArchivedShellSnapshot = withShellWire(
  z.looseObject({
    schemaVersion: PositiveInt,
    snapshotSequence: NonNegativeInt,
    projects: z.array(OrchestrationProjectShell),
    threads: z.array(OrchestrationV2ThreadShell),
  }),
  ["projects", "threads"],
);
export type OrchestrationV2ArchivedShellSnapshot = z.infer<
  typeof OrchestrationV2ArchivedShellSnapshot
>;
/** The `commandId` stamp on a `thread.visit` and the like; re-exported for facades. */
export type { CommandId };
