// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import {
  OrchestrationV2ThreadHandoff,
  ThreadHandoffCancelInput,
  ThreadHandoffInput,
  ThreadHandoffOptionsResult,
  ThreadHandoffStartInput,
} from "../../schemas/orchestration/threadHandoff.ts";
import {
  ThreadWorkspaceMoveInput,
  ThreadWorkspaceMoveResult,
} from "../../schemas/orchestration/threadWorkspace.ts";
import { defineMethod } from "../spec.ts";

export const threadWorkspaceMethods = {
  /**
   * Changes the workspace of an idle thread and detaches its old provider session. A scratch
   * target can create a scratch project. A project-directory target repairs the project root.
   * The server also moves the thread's scheduled tasks. Requires `orchestration:operate`.
   */
  "threads.moveWorkspace": defineMethod({
    payload: ThreadWorkspaceMoveInput,
    success: ThreadWorkspaceMoveResult,
    stream: false,
    scope: "orchestration:operate",
  }),
  /** Lists linked destinations and project choices. Requires `orchestration:read`. */
  "threadHandoff.options": defineMethod({
    payload: ThreadHandoffInput,
    success: ThreadHandoffOptionsResult,
    stream: false,
    scope: "orchestration:read",
  }),
  /**
   * Transfers the thread to a linked environment. Accepting an agent request can queue the
   * move until its active turn ends.
   * A departed thread stays readable at its source and can run at its destination.
   * Requires `orchestration:operate`.
   */
  "threadHandoff.start": defineMethod({
    payload: ThreadHandoffStartInput,
    success: OrchestrationV2ThreadHandoff,
    stream: false,
    scope: "orchestration:operate",
  }),
  /**
   * Declines the agent request named by `turnItemId`, or cancels a move waiting for a turn.
   * Requires `orchestration:operate`.
   */
  "threadHandoff.cancel": defineMethod({
    payload: ThreadHandoffCancelInput,
    success: z.looseObject({}),
    stream: false,
    scope: "orchestration:operate",
  }),
  /**
   * Lifts the restrictions of a limited link on a thread imported into this environment.
   * Requires a destination user session with `orchestration:operate`.
   */
  "threadHandoff.adopt": defineMethod({
    payload: ThreadHandoffInput,
    success: z.looseObject({}),
    stream: false,
    scope: "orchestration:operate",
  }),
} as const;
