// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import {
  EnvironmentId,
  GitRefName,
  ProjectId,
  ThreadId,
  TrimmedNonEmptyString,
  TurnItemId,
  forwardCompatibleLiteral,
  taggedUnionWithUnknown,
} from "../common.ts";
import { Project } from "../projects.ts";

const handoff = {
  handoffId: TrimmedNonEmptyString,
  environmentId: EnvironmentId,
  label: z.string(),
};
const destination = {
  projectId: ProjectId.optional(),
  continuationPrompt: z.string().optional(),
};

// A move to a linked environment, from queued until the turn ends to departed or failed.
export const OrchestrationV2ThreadHandoff = taggedUnionWithUnknown("state", [
  z.looseObject({
    state: z.literal("pending"),
    ...handoff,
    ...destination,
    acceptedAt: z.string().optional(),
  }),
  z.looseObject({
    state: z.literal("departing"),
    ...handoff,
    ...destination,
    confirmingImport: z.literal(true).optional(),
    sentScratch: TrimmedNonEmptyString.max(256).optional(),
    sentBundle: z
      .looseObject({
        attachmentId: TrimmedNonEmptyString.max(256),
        branch: GitRefName.nullable(),
        tip: TrimmedNonEmptyString.max(64),
        snapshot: TrimmedNonEmptyString.max(64),
      })
      .optional(),
  }),
  z.looseObject({ state: z.literal("departed"), ...handoff, threadId: ThreadId }),
  z.looseObject({ state: z.literal("failed"), ...handoff, lastError: z.string() }),
]);
export type OrchestrationV2ThreadHandoff = z.infer<typeof OrchestrationV2ThreadHandoff>;

export const OrchestrationV2HandoffRequestStatus = forwardCompatibleLiteral([
  "pending",
  "accepted",
  "declined",
  "cancelled",
]);
export type OrchestrationV2HandoffRequestStatus = z.infer<
  typeof OrchestrationV2HandoffRequestStatus
>;

export const OrchestrationV2HandoffRequestFields = {
  type: z.literal("handoff_request"),
  environmentId: EnvironmentId.optional(),
  label: z.string().optional(),
  projectId: ProjectId.optional(),
  continuationPrompt: z.string().optional(),
  handoffStatus: OrchestrationV2HandoffRequestStatus,
  acceptedEnvironmentId: EnvironmentId.optional(),
  acceptedLabel: z.string().optional(),
  acceptedHandoffId: TrimmedNonEmptyString.optional(),
  failure: z.string().optional(),
} as const;

export const ThreadHandoffProjectChoice = Project.pick({
  id: true,
  title: true,
  workspaceRoot: true,
});
export type ThreadHandoffProjectChoice = z.infer<typeof ThreadHandoffProjectChoice>;

export const ThreadHandoffOption = z.looseObject({
  environmentId: EnvironmentId,
  label: z.string(),
  projectId: ProjectId.nullable(),
  reason: z.string().nullable(),
  projectSelectionRequired: z.boolean().optional(),
  projectChoices: z.array(ThreadHandoffProjectChoice).optional(),
});
export type ThreadHandoffOption = z.infer<typeof ThreadHandoffOption>;

export const ThreadHandoffInput = z.looseObject({ threadId: ThreadId });
export type ThreadHandoffInput = z.input<typeof ThreadHandoffInput>;

export const ThreadHandoffOptionsResult = z.looseObject({
  options: z.array(ThreadHandoffOption),
  scratch: z.boolean().optional(),
});
export type ThreadHandoffOptionsResult = z.infer<typeof ThreadHandoffOptionsResult>;

export const ThreadHandoffStartInput = z.looseObject({
  ...ThreadHandoffInput.shape,
  environmentId: EnvironmentId,
  projectId: ProjectId.optional(),
  // The agent request this move accepts, when present.
  turnItemId: TurnItemId.optional(),
});
export type ThreadHandoffStartInput = z.input<typeof ThreadHandoffStartInput>;

export const ThreadHandoffCancelInput = z.looseObject({
  ...ThreadHandoffInput.shape,
  turnItemId: TurnItemId.optional(),
  /** Limit cancellation or dismissal to this move. */
  handoffId: TrimmedNonEmptyString.optional(),
});
export type ThreadHandoffCancelInput = z.input<typeof ThreadHandoffCancelInput>;
