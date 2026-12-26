// ---
// relationships:
//   implements: library
// ---
/** Thread lifecycle and setting commands of `OrchestrationV2Command`. */
import { z } from "zod";
import { ThreadToolOverrides } from "../../agentTools.ts";
import {
  CommandId,
  GitRefName,
  GuestMessageId,
  IsoDateTime,
  MessageId,
  ProjectId,
  ProviderDriverKind,
  ProviderSessionId,
  RunId,
  ThreadId,
  TrimmedNonEmptyString,
} from "../../common.ts";
import {
  ModelSelection,
  OrchestrationV2CreationFields,
  ProviderInteractionMode,
  RuntimeMode,
} from "../model.ts";
import { OrchestrationV2ProviderThreadNativeMetadata } from "../providerState.ts";
import { ThreadLinkedPullRequest } from "../pullRequest.ts";
import { OrchestrationV2ThreadReference } from "../threadLink.ts";
import { ThreadTag } from "../threadTags.ts";
import {
  OrchestrationV2LimitRecoveryUpdate,
  ThreadGroupInput,
  ThreadTitleRegenerationOutcome,
} from "../thread.ts";

const stamped = { commandId: CommandId, threadId: ThreadId } as const;

/**
 * Stop a thread's work on a server that advertises the `threadStop`
 * capability. `reason` is any string the caller supplies; it is never
 * trimmed or bounded. `ThreadsApi.stop` keeps sending `run.interrupt`.
 */
export const ThreadStopCommand = z.looseObject({
  type: z.literal("thread.stop"),
  ...stamped,
  reason: z.string().optional(),
  /** On stock 0.1.18, attach the initiating thread to the stop record. */
  stoppedBy: OrchestrationV2ThreadReference.optional(),
  /** False when the caller stops the delegated tasks itself. Otherwise stop also stops them. */
  stopDelegatedTasks: z.boolean().optional(),
});
export type ThreadStopCommand = z.infer<typeof ThreadStopCommand>;

export const ThreadCreateCommand = z.looseObject({
  type: z.literal("thread.create"),
  ...OrchestrationV2CreationFields,
  ...stamped,
  projectId: ProjectId,
  title: TrimmedNonEmptyString,
  /** Keeps `title` as a user's name: no generated title replaces it. */
  titleRenamed: z.boolean().optional(),
  modelSelection: ModelSelection,
  runtimeMode: RuntimeMode,
  interactionMode: ProviderInteractionMode,
  branch: GitRefName.nullable(),
  worktreePath: TrimmedNonEmptyString.nullable(),
  toolOverrides: ThreadToolOverrides.optional(),
  /** The starting group, applied when thread groups are enabled. */
  group: ThreadGroupInput.optional(),
  importedNativeThread: z
    .looseObject({
      ref: z.looseObject({
        driver: ProviderDriverKind,
        nativeId: TrimmedNonEmptyString,
        strength: z.literal("strong"),
      }),
      metadata: OrchestrationV2ProviderThreadNativeMetadata.optional(),
    })
    .optional(),
});
export type ThreadCreateCommand = z.infer<typeof ThreadCreateCommand>;

// Replaces the thread's switches. The next turn starts a session using them.
export const ThreadToolOverridesSetCommand = z.looseObject({
  type: z.literal("thread.tool-overrides.set"),
  ...stamped,
  toolOverrides: ThreadToolOverrides,
});
export type ThreadToolOverridesSetCommand = z.infer<typeof ThreadToolOverridesSetCommand>;

const simple = <T extends string>(type: T) => z.looseObject({ type: z.literal(type), ...stamped });
export const ThreadArchiveCommand = simple("thread.archive");
export const ThreadUnarchiveCommand = simple("thread.unarchive");
export const ThreadDeleteCommand = z.looseObject({
  type: z.literal("thread.delete"),
  ...stamped,
  /** Delete only a thread with no runs and no messages; otherwise succeed without a change. */
  onlyIfUnused: z.boolean().optional(),
});
export const ThreadUnpinCommand = simple("thread.unpin");
export const ThreadMarkUnreadCommand = simple("thread.mark-unread");
export const ThreadGuestShareCloseCommand = simple("thread.guest-share.close");
export const ThreadGuestMessageDismissCommand = z.looseObject({
  type: z.literal("thread.guest-message.dismiss"),
  ...stamped,
  guestMessageId: GuestMessageId,
});
export const ThreadSettleCommand = z.looseObject({
  type: z.literal("thread.settle"),
  ...stamped,
  /** The server refuses the settle when a newer run started. */
  expectedLatestRunId: RunId.optional(),
  settledAt: IsoDateTime.optional(),
});
/** Server-internal settlement by the sweep; listed because the union carries it. */
export const ThreadAutoSettleCommand = z.looseObject({
  type: z.literal("thread.auto-settle"),
  ...stamped,
  snapshotAt: IsoDateTime,
  settledAt: IsoDateTime.optional(),
});
export const ThreadUnsettleCommand = z.looseObject({
  type: z.literal("thread.unsettle"),
  ...stamped,
  reason: z.literal("user"),
  /** Undoing a settle restores the Active anchor it cleared instead of moving the thread up. */
  restoreUnsettledAt: IsoDateTime.nullable().optional(),
});
export const ThreadSnoozeCommand = z.looseObject({
  type: z.literal("thread.snooze"),
  ...stamped,
  snoozedUntil: IsoDateTime,
});
export const ThreadUnsnoozeCommand = z.looseObject({
  type: z.literal("thread.unsnooze"),
  ...stamped,
  reason: z.literal("user"),
});
export const ThreadAutoSettleSetCommand = z.looseObject({
  type: z.literal("thread.auto-settle.set"),
  ...stamped,
  enabled: z.boolean(),
});
export const ThreadPinCommand = z.looseObject({
  type: z.literal("thread.pin"),
  ...stamped,
  orderKey: TrimmedNonEmptyString.optional(),
});
export const ThreadPinReorderCommand = z.looseObject({
  type: z.literal("thread.pin.reorder"),
  ...stamped,
  orderKey: TrimmedNonEmptyString,
});
export const ThreadActiveReorderCommand = z.looseObject({
  type: z.literal("thread.active.reorder"),
  ...stamped,
  orderKey: TrimmedNonEmptyString,
});
/** Add (`tagged: true`) or remove one tag; the server records `thread.tags-updated`. */
export const ThreadTagSetCommand = z.looseObject({
  type: z.literal("thread.tag.set"),
  ...stamped,
  tag: ThreadTag,
  tagged: z.boolean(),
});
/** Join or leave a group. The server can guard the change against the current membership. */
export const ThreadGroupSetCommand = z.looseObject({
  type: z.literal("thread.group.set"),
  ...stamped,
  group: ThreadGroupInput.nullable(),
  expectedGroup: ThreadGroupInput.nullable().optional(),
});
export type ThreadGroupSetCommand = z.infer<typeof ThreadGroupSetCommand>;

export const ThreadVisitCommand = z.looseObject({
  type: z.literal("thread.visit"),
  ...stamped,
  /** Watermark of the thread state the viewer has seen; the server keeps the maximum. */
  visitedAt: IsoDateTime,
  /** The user opened the thread, as opposed to new activity on an open one. */
  opened: z.boolean().optional(),
  /** The search that led to the open. Used only with `opened`. */
  searchQuery: z.string().max(200).optional(),
});
/** The fields of `thread.metadata.update` a caller chooses; absent fields leave the thread unchanged. */
export const ThreadMetadataUpdatePayload = z.looseObject({
  title: TrimmedNonEmptyString.optional(),
  /** Kick off (true) or abandon (false) an async title regeneration. */
  regenerateTitle: z.boolean().optional(),
  branch: GitRefName.nullable().optional(),
  worktreePath: TrimmedNonEmptyString.nullable().optional(),
  expectedWorktreePath: TrimmedNonEmptyString.nullable().optional(),
  expectedBranch: GitRefName.nullable().optional(),
  /** Resume a run in the same commit as the workspace change. */
  continuation: z.looseObject({ messageId: MessageId, resumeRunId: RunId }).optional(),
  /** Reject unless no message or run has landed on this thread. */
  expectedEmpty: z.boolean().optional(),
  limitRecovery: OrchestrationV2LimitRecoveryUpdate.nullable().optional(),
  /** Link (object) or unlink (null) a pull request; absent leaves it unchanged. */
  linkedPullRequest: ThreadLinkedPullRequest.nullable().optional(),
});
export type ThreadMetadataUpdatePayload = z.infer<typeof ThreadMetadataUpdatePayload>;
export const ThreadMetadataUpdateCommand = z.looseObject({
  type: z.literal("thread.metadata.update"),
  ...stamped,
  ...ThreadMetadataUpdatePayload.shape,
});
export type ThreadMetadataUpdateCommand = z.infer<typeof ThreadMetadataUpdateCommand>;
export const ThreadTitleRegenerationCompleteCommand = z.looseObject({
  type: z.literal("thread.title.regeneration.complete"),
  ...stamped,
  requestId: CommandId,
  title: TrimmedNonEmptyString.optional(),
  outcome: ThreadTitleRegenerationOutcome.optional(),
});
export const ThreadRuntimeModeSetCommand = z.looseObject({
  type: z.literal("thread.runtime-mode.set"),
  ...stamped,
  runtimeMode: RuntimeMode,
});
export const ThreadInteractionModeSetCommand = z.looseObject({
  type: z.literal("thread.interaction-mode.set"),
  ...stamped,
  interactionMode: ProviderInteractionMode,
});
export const ThreadModelSelectionSetCommand = z.looseObject({
  type: z.literal("thread.model-selection.set"),
  ...stamped,
  modelSelection: ModelSelection,
});
export const ProviderSwitchCommand = z.looseObject({
  type: z.literal("provider.switch"),
  ...stamped,
  modelSelection: ModelSelection,
});
export const ProviderSessionDetachCommand = z.looseObject({
  type: z.literal("provider-session.detach"),
  ...stamped,
  providerSessionId: ProviderSessionId,
  reason: z.string().optional(),
});

export const threadCommandMembers = [
  ThreadStopCommand,
  ThreadCreateCommand,
  ThreadArchiveCommand,
  ThreadUnarchiveCommand,
  ThreadDeleteCommand,
  ThreadSettleCommand,
  ThreadAutoSettleCommand,
  ThreadUnsettleCommand,
  ThreadSnoozeCommand,
  ThreadUnsnoozeCommand,
  ThreadAutoSettleSetCommand,
  ThreadPinCommand,
  ThreadUnpinCommand,
  ThreadPinReorderCommand,
  ThreadActiveReorderCommand,
  ThreadTagSetCommand,
  ThreadGroupSetCommand,
  ThreadToolOverridesSetCommand,
  ThreadVisitCommand,
  ThreadMarkUnreadCommand,
  ThreadGuestShareCloseCommand,
  ThreadGuestMessageDismissCommand,
  ThreadMetadataUpdateCommand,
  ThreadTitleRegenerationCompleteCommand,
  ThreadRuntimeModeSetCommand,
  ThreadInteractionModeSetCommand,
  ThreadModelSelectionSetCommand,
  ProviderSwitchCommand,
  ProviderSessionDetachCommand,
] as const;
