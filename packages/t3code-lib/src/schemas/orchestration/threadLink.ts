// ---
// relationships:
//   implements: library
// ---
/**
 * Where a thread came from when a linked environment started it. The server
 * sets both when it creates the thread; a client never sends them.
 */
import { z } from "zod";
import { AuthMcpClientGrantedAccess } from "../auth.ts";
import {
  EnvironmentId,
  NonNegativeInt,
  RunId,
  ThreadId,
  TrimmedNonEmptyString,
} from "../common.ts";

/** The MCP client session of the linked environment whose agent started this work here. */
export const OrchestrationV2LinkOrigin = z.looseObject({
  sessionId: TrimmedNonEmptyString,
  label: z.string(),
  /** Omitted when the origin was stamped before access was recorded. */
  access: AuthMcpClientGrantedAccess.optional(),
  /** The destination user took over this imported thread. */
  adopted: z.literal(true).optional(),
});
export type OrchestrationV2LinkOrigin = z.infer<typeof OrchestrationV2LinkOrigin>;

/** The thread in a linked environment that delegated this one. */
export const OrchestrationV2DelegatedFrom = z.looseObject({
  environmentId: EnvironmentId,
  threadId: ThreadId,
  title: z.string(),
});
export type OrchestrationV2DelegatedFrom = z.infer<typeof OrchestrationV2DelegatedFrom>;

/**
 * The thread in a linked environment whose agent sent a message here, and its title then.
 * `senderThreadId` names only a thread in this environment.
 */
export const OrchestrationV2LinkedSender = z.looseObject({
  environmentId: EnvironmentId,
  threadId: ThreadId,
  title: z.string(),
});
export type OrchestrationV2LinkedSender = z.infer<typeof OrchestrationV2LinkedSender>;

/** The thread an action is from or about. Local references can omit the environment. */
export const OrchestrationV2ThreadReference = z.looseObject({
  threadId: ThreadId,
  environmentId: EnvironmentId.optional(),
  title: z.string().optional(),
});
export type OrchestrationV2ThreadReference = z.infer<typeof OrchestrationV2ThreadReference>;

/**
 * The workflow run a thread is an agent step of, with the step's name. `environmentId` is where
 * the run lives, which is another environment for a step that runs through a link. Only the
 * server sets it.
 */
export const OrchestrationV2WorkflowOrigin = z.looseObject({
  environmentId: EnvironmentId,
  runId: TrimmedNonEmptyString,
  workflow: TrimmedNonEmptyString,
  step: TrimmedNonEmptyString,
});
export type OrchestrationV2WorkflowOrigin = z.infer<typeof OrchestrationV2WorkflowOrigin>;

/** The thread in a linked environment that does the work of a delegated task. */
export const OrchestrationV2RemoteTaskChild = z.looseObject({
  environmentId: EnvironmentId,
  threadId: ThreadId,
  label: z.string(),
  /** The title it launched with there; absent on tasks recorded before it was kept. */
  title: z.string().optional(),
  runId: RunId.optional(),
  stoppedThere: z.boolean().optional(),
  stopCount: NonNegativeInt.optional(),
});
export type OrchestrationV2RemoteTaskChild = z.infer<typeof OrchestrationV2RemoteTaskChild>;
