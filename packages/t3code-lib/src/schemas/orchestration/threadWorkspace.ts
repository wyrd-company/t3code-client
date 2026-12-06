// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import { ProjectId, ThreadId, TrimmedNonEmptyString } from "../common.ts";

export const ThreadWorkspaceDestination = z.discriminatedUnion("type", [
  z.looseObject({ type: z.literal("project"), projectId: ProjectId }),
  z.looseObject({ type: z.literal("scratch") }),
  z.looseObject({ type: z.literal("directory"), path: TrimmedNonEmptyString }),
  z.looseObject({ type: z.literal("project-directory"), path: TrimmedNonEmptyString }),
]);
export type ThreadWorkspaceDestination = z.input<typeof ThreadWorkspaceDestination>;

export const ThreadWorkspaceMoveInput = z.looseObject({
  threadId: ThreadId,
  target: ThreadWorkspaceDestination,
});
export type ThreadWorkspaceMoveInput = z.input<typeof ThreadWorkspaceMoveInput>;

export const ThreadWorkspaceMoveResult = z.looseObject({
  projectId: ProjectId,
  cwd: TrimmedNonEmptyString,
});
export type ThreadWorkspaceMoveResult = z.infer<typeof ThreadWorkspaceMoveResult>;
