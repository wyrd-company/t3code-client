import { expect, it } from "vite-plus/test";
import { makeTurnItem } from "../../test/support/threadFixtures.ts";
import { DatabaseStorageStatus } from "./databaseStorage.ts";
import {
  ServerProcessDiagnosticsEntry,
  ServerProcessResourceHistorySummary,
} from "./diagnostics.ts";
import { ManagedPolicySummaryLimits } from "./managedPolicy.ts";
import { McpGatewayServer } from "./mcpGateway.ts";
import { OrchestrationV2CheckpointScope } from "./orchestration/checkpoints.ts";
import { OrchestrationV2ContextHandoff } from "./orchestration/context.ts";
import { OrchestrationV2ConversationMessage } from "./orchestration/messages.ts";
import {
  OrchestrationV2ProviderGoal,
  OrchestrationV2ProviderThreadNativeMetadata,
} from "./orchestration/providerState.ts";
import { ThreadPullRequestWatch } from "./orchestration/pullRequest.ts";
import {
  OrchestrationV2DelegatedCompletionTaskDelivery,
  OrchestrationV2RestartCancelledBackgroundWork,
  OrchestrationV2Subagent,
} from "./orchestration/runs.ts";
import { ThreadTurnRepositoryDiff } from "./orchestration/stream.ts";
import {
  OrchestrationV2AppThread,
  OrchestrationV2AppThreadLineage,
} from "./orchestration/thread.ts";
import { OrchestrationV2TurnItem } from "./orchestration/turnItems.ts";
import { ServerProviderAuth, ServerProviderModel, ServerProviderUsageWindow } from "./provider.ts";
import { PullRequestActivity, PullRequestDetail } from "./pullRequestDetail.ts";
import { PullRequestComment } from "./pullRequestParts.ts";
import { HostDiskSnapshot } from "./resourceTelemetry.ts";
import { OrchestrationV2DispatchCommandError } from "./rpcErrors/orchestration.ts";
import { ScheduledTask } from "./scheduledTask.ts";
import { StorageCleanupReportEntry } from "./storageCleanup.ts";
import { UsageBucket } from "./usage.ts";
import { TaskFolder } from "./workspaceFolders.ts";

const at = "2030-01-01T00:00:00.000Z";
const sampleThread = { threadId: "sample-thread", title: "Sample thread" };
const literalPath = "/srv/sample ";

it.each([
  ["managed policy's gateway switch", ManagedPolicySummaryLimits.shape.mcpGateway, false, "off"],
  [
    "gateway reachability reason",
    McpGatewayServer.shape.unreachableReason,
    "untrusted-certificate",
    1,
  ],
  ["provider endpoint detection", ServerProviderAuth.shape.endpointUnknown, true, "unknown"],
  ["model notice", ServerProviderModel.shape.notice, "Sample notice", false],
  ["usage window overage", ServerProviderUsageWindow.shape.overageAllowed, true, "yes"],
  ["T3-attributed usage cost", UsageBucket.shape.t3CostUsd, 1.5, "1.5"],
  ["priced cache tokens", UsageBucket.shape.pricedCachedInputTokens, 42, -1],
  ["process name", ServerProcessDiagnosticsEntry.shape.name, "Sample process", true],
  [
    "resource history process name",
    ServerProcessResourceHistorySummary.shape.name,
    "Sample process",
    1,
  ],
  ["WSL drive flag", HostDiskSnapshot.shape.isWslDrive, true, "wsl"],
  ["online database reclaim", DatabaseStorageStatus.shape.canReclaimIncremental, true, 1],
  ["cleanup entry reclaimed bytes", StorageCleanupReportEntry.shape.bytesFreed, 7, "7"],
  ["thread launch attribution", OrchestrationV2AppThread.shape.launchedFrom, sampleThread, {}],
  [
    "side-chat context ID",
    OrchestrationV2AppThreadLineage.shape.sideChatContextThreadId,
    "sample-thread",
    1,
  ],
  [
    "shared delegation delivery",
    OrchestrationV2DelegatedCompletionTaskDelivery.shape.sharedRemoteResult,
    true,
    false,
  ],
  [
    "background work run ID",
    OrchestrationV2RestartCancelledBackgroundWork.shape.runId,
    "sample-run",
    1,
  ],
  ["delegated remote result", OrchestrationV2Subagent.shape.remoteResultRunId, "sample-run", 1],
  [
    "provider instruction stamp",
    OrchestrationV2ProviderThreadNativeMetadata.shape.deliveredInstructions,
    { nativeThreadId: "sample-session", instructions: "sample-stamp" },
    {},
  ],
  ["provider goal start time", OrchestrationV2ProviderGoal.shape.startedAt, at, 1],
  [
    "context history omitted runs",
    OrchestrationV2ContextHandoff.shape.history.unwrap().shape.omittedRuns,
    [{ runId: "sample-run", throughOrdinal: 4 }],
    [{ runId: "sample-run", throughOrdinal: "four" }],
  ],
  [
    "question's native session",
    OrchestrationV2ConversationMessage.shape.askingProviderThreadId,
    "sample-session",
    1,
  ],
  [
    "dispatch error code",
    OrchestrationV2DispatchCommandError.shape.code,
    "background_work_running",
    1,
  ],
  ["schedule creator thread", ScheduledTask.shape.createdFrom, sampleThread, {}],
  ["worktree base branch", TaskFolder.shape.baseBranch, "main", 1],
  ["checkpoint working directory", OrchestrationV2CheckpointScope.shape.cwd, literalPath, " "],
  [
    "checkpoint repository path",
    OrchestrationV2CheckpointScope.shape.repositoryPath,
    literalPath,
    " ",
  ],
  [
    "checkpoint diff repository path",
    ThreadTurnRepositoryDiff.shape.repositoryPath,
    literalPath,
    " ",
  ],
  ["confirmed approval note", PullRequestComment.shape.approvalConfirmed, true, 1],
  [
    "merge blocked on unresolved threads",
    PullRequestDetail.shape.unresolvedThreadsBlockMerge,
    true,
    1,
  ],
  ["confirmed current approvers", PullRequestActivity.shape.currentApprovers, [], [false]],
  ["re-requested watch time", ThreadPullRequestWatch.shape.requestedAt, at, 1],
  ["expected checks on a new head", ThreadPullRequestWatch.shape.checksExpected, true, 1],
  [
    "reported pre-merge failure",
    ThreadPullRequestWatch.shape.reportedPreMergeFailures,
    { remarkId: "sample-note", digest: "sample-digest" },
    { remarkId: "sample-note" },
  ],
] as const)("decodes %s and rejects a malformed value", (_name, schema, valid, invalid) => {
  expect(schema.parse(valid)).toEqual(valid);
  expect(schema.safeParse(invalid).success).toBe(false);
});

it("retains typed image dimensions and expired output on a dynamic tool item", () => {
  const item = makeTurnItem("dynamic_tool", {
    toolName: "sample-tool",
    input: {},
    outputExpired: true,
    viewedImageDimensions: { width: 320, height: 240 },
  });
  expect(OrchestrationV2TurnItem.parse(item)).toMatchObject({
    type: "dynamic_tool",
    outputExpired: true,
    viewedImageDimensions: { width: 320, height: 240 },
  });
  expect(OrchestrationV2TurnItem.safeParse({ ...item, outputExpired: false }).success).toBe(false);
});
