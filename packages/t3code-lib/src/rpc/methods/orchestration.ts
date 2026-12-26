// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import { VoidSuccess, defineMethod } from "../spec.ts";
import {
  OrchestrationV2CommandOutputFrame,
  OrchestrationV2SubscribeCommandOutputInput,
} from "../../schemas/orchestration/commandOutput.ts";
import { OrchestrationV2Command } from "../../schemas/orchestration/commands.ts";
import { OrchestrationV2ThreadProjection } from "../../schemas/orchestration/projection.ts";
import {
  OrchestrationV2ArchivedShellSnapshot,
  OrchestrationV2GetArchivedShellSnapshotInput,
  OrchestrationV2ShellStreamItem,
  OrchestrationV2SubscribeShellInput,
} from "../../schemas/orchestration/shell.ts";
import {
  OrchestrationV2GetOlderSettledThreadsInput,
  OrchestrationV2GetThreadFamilyInput,
  OrchestrationV2GetWorktreeThreadIdsInput,
  OrchestrationV2OlderSettledThreadsPage,
  OrchestrationV2ThreadFamily,
  OrchestrationV2WorktreeThreadIds,
} from "../../schemas/orchestration/shellOmittedRows.ts";
import {
  OrchestrationV2GetThreadTitlesInput,
  OrchestrationV2PromptSuggestion,
  OrchestrationV2SubscribePromptSuggestionInput,
  OrchestrationV2ThreadLinkMetadataMap,
  OrchestrationV2ThreadTitles,
} from "../../schemas/orchestration/threadReads.ts";
import {
  OrchestrationGetFullThreadDiffInput,
  OrchestrationGetFullThreadDiffResult,
  OrchestrationGetTurnDiffInput,
  OrchestrationGetTurnDiffResult,
  OrchestrationGetWorkflowScriptInput,
  OrchestrationGetWorkflowScriptResult,
  OrchestrationSearchThreadsInput,
  OrchestrationSearchThreadsResult,
  OrchestrationV2DispatchCommandResult,
  OrchestrationV2GetThreadProjectionInput,
  OrchestrationV2GetTurnItemInput,
  OrchestrationV2GetTurnItemResult,
  OrchestrationV2StopWorkflowInput,
  OrchestrationV2SubscribeThreadInput,
  OrchestrationV2ThreadLaunchInput,
  OrchestrationV2ThreadLaunchResult,
  OrchestrationV2ThreadStreamItem,
} from "../../schemas/orchestration/stream.ts";
import {
  OrchestrationV2GetNativeChildWorkInput,
  OrchestrationV2GetNativeChildWorkResult,
} from "../../schemas/orchestration/nativeChildWork.ts";
import {
  OrchestrationV2SearchThreadInput,
  OrchestrationV2SearchThreadResult,
} from "../../schemas/orchestration/threadFind.ts";
import {
  OrchestrationV2ForceStopThreadInput,
  OrchestrationV2ForceStopThreadResult,
} from "../../schemas/orchestration/threadForceStop.ts";

const read = "orchestration:read";
const operate = "orchestration:operate";

function signsOutProvider(text: string, attachments: readonly unknown[] | undefined): boolean {
  return attachments?.length === 0 && text.trim().toLowerCase() === "/logout";
}

function dispatchScopes(command: z.infer<typeof OrchestrationV2Command>) {
  switch (command.type) {
    case "message.dispatch":
    case "queued-run.edit":
      return signsOutProvider(command.text, command.attachments)
        ? ["providers:manage" as const]
        : [];
    case "delegated_task.request":
      return signsOutProvider(command.task, []) ? ["providers:manage" as const] : [];
    default:
      return [];
  }
}

export const orchestrationMethods = {
  /** Dispatch with `orchestration:operate`. Stock 0.1.18 can record `stoppedBy` on stops and `answeredBy` on recorded answers to user-input questions. */
  "orchestration.dispatchCommand": defineMethod({
    payload: OrchestrationV2Command,
    success: OrchestrationV2DispatchCommandResult,
    stream: false,
    scope: operate,
    payloadScopes: dispatchScopes,
  }),
  "orchestration.launchThread": defineMethod({
    payload: OrchestrationV2ThreadLaunchInput,
    success: OrchestrationV2ThreadLaunchResult,
    stream: false,
    scope: operate,
    payloadScopes: ({ initialMessage }) =>
      initialMessage !== undefined &&
      signsOutProvider(initialMessage.text, initialMessage.attachments)
        ? ["providers:manage"]
        : [],
  }),
  "orchestration.getThreadProjection": defineMethod({
    payload: OrchestrationV2GetThreadProjectionInput,
    success: OrchestrationV2ThreadProjection,
    stream: false,
    scope: read,
  }),
  "orchestration.getTurnItem": defineMethod({
    payload: OrchestrationV2GetTurnItemInput,
    success: OrchestrationV2GetTurnItemResult,
    stream: false,
    scope: read,
  }),
  "orchestration.getWorkflowScript": defineMethod({
    payload: OrchestrationGetWorkflowScriptInput,
    success: OrchestrationGetWorkflowScriptResult,
    stream: false,
    scope: read,
  }),
  /** Reads an Antigravity-native subagent's children; other threads answer no children. */
  "orchestration.getNativeChildWork": defineMethod({
    payload: OrchestrationV2GetNativeChildWorkInput,
    success: OrchestrationV2GetNativeChildWorkResult,
    stream: false,
    scope: read,
  }),
  "orchestration.stopWorkflow": defineMethod({
    payload: OrchestrationV2StopWorkflowInput,
    success: VoidSuccess,
    stream: false,
    scope: operate,
  }),
  "orchestration.forceStopThread": defineMethod({
    payload: OrchestrationV2ForceStopThreadInput,
    success: OrchestrationV2ForceStopThreadResult,
    stream: false,
    scope: operate,
  }),
  "orchestration.getTurnDiff": defineMethod({
    payload: OrchestrationGetTurnDiffInput,
    success: OrchestrationGetTurnDiffResult,
    stream: false,
    scope: read,
  }),
  "orchestration.getFullThreadDiff": defineMethod({
    payload: OrchestrationGetFullThreadDiffInput,
    success: OrchestrationGetFullThreadDiffResult,
    stream: false,
    scope: read,
  }),
  "orchestration.searchThreads": defineMethod({
    payload: OrchestrationSearchThreadsInput,
    success: OrchestrationSearchThreadsResult,
    stream: false,
    scope: read,
  }),
  "orchestration.searchThread": defineMethod({
    payload: OrchestrationV2SearchThreadInput,
    success: OrchestrationV2SearchThreadResult,
    stream: false,
    scope: read,
  }),
  /** Streams progressively better results; the last one has `complete: true`. */
  "orchestration.searchThreadStream": defineMethod({
    payload: OrchestrationV2SearchThreadInput,
    success: OrchestrationV2SearchThreadResult,
    stream: true,
    scope: read,
  }),
  "orchestration.getArchivedShellSnapshot": defineMethod({
    payload: OrchestrationV2GetArchivedShellSnapshotInput,
    success: OrchestrationV2ArchivedShellSnapshot,
    stream: false,
    scope: read,
  }),
  "orchestration.getThreadFamily": defineMethod({
    payload: OrchestrationV2GetThreadFamilyInput,
    success: OrchestrationV2ThreadFamily,
    stream: false,
    scope: read,
  }),
  "orchestration.getThreadTitles": defineMethod({
    payload: OrchestrationV2GetThreadTitlesInput,
    success: OrchestrationV2ThreadTitles,
    stream: false,
    scope: read,
  }),
  "orchestration.getThreadLinkMetadata": defineMethod({
    payload: OrchestrationV2GetThreadTitlesInput,
    success: OrchestrationV2ThreadLinkMetadataMap,
    stream: false,
    scope: read,
  }),
  "orchestration.getWorktreeThreadIds": defineMethod({
    payload: OrchestrationV2GetWorktreeThreadIdsInput,
    success: OrchestrationV2WorktreeThreadIds,
    stream: false,
    scope: read,
  }),
  "orchestration.getOlderSettledThreads": defineMethod({
    payload: OrchestrationV2GetOlderSettledThreadsInput,
    success: OrchestrationV2OlderSettledThreadsPage,
    stream: false,
    scope: read,
  }),
  "orchestration.subscribeShell": defineMethod({
    payload: OrchestrationV2SubscribeShellInput,
    success: OrchestrationV2ShellStreamItem,
    stream: true,
    scope: read,
  }),
  "orchestration.subscribeThread": defineMethod({
    payload: OrchestrationV2SubscribeThreadInput,
    success: OrchestrationV2ThreadStreamItem,
    stream: true,
    scope: read,
  }),
  /** One command row's output; the stream ends after a frame with `running: false`. */
  "orchestration.subscribeCommandOutput": defineMethod({
    payload: OrchestrationV2SubscribeCommandOutputInput,
    success: OrchestrationV2CommandOutputFrame,
    stream: true,
    scope: read,
  }),
  "orchestration.subscribePromptSuggestion": defineMethod({
    payload: OrchestrationV2SubscribePromptSuggestionInput,
    success: OrchestrationV2PromptSuggestion,
    stream: true,
    scope: read,
  }),
} as const;
