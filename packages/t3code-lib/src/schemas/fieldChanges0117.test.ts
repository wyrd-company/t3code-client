import { expect, it } from "vite-plus/test";
import {
  makeAppThread,
  makeProjection,
  makeShellThread,
  makeTurnItem,
} from "../../test/support/threadFixtures.ts";
import { ExecutionEnvironmentCapabilities } from "./environment.ts";
import { GitActionProgressEvent } from "./git.ts";
import { HostPressure } from "./hostPressure.ts";
import { DatabaseMigrationProgress } from "./httpErrors.ts";
import { KeybindingCommandInput } from "./keybindings.ts";
import { McpGatewayServers } from "./mcpGateway.ts";
import { OrchestrationV2HistoricalMessage } from "./orchestration/context.ts";
import {
  OrchestrationV2ConversationMessage,
  OrchestrationV2PlanArtifact,
} from "./orchestration/messages.ts";
import { ProviderApprovalOption } from "./orchestration/model.ts";
import { OrchestrationV2ThreadDetailSnapshot } from "./orchestration/projection.ts";
import { ThreadPullRequestLink, ThreadPullRequestWatch } from "./orchestration/pullRequest.ts";
import { OrchestrationV2Subagent } from "./orchestration/runs.ts";
import {
  OrchestrationV2ShellStreamItem,
  OrchestrationV2ThreadShell,
} from "./orchestration/shell.ts";
import { OrchestrationV2ThreadStreamItem } from "./orchestration/stream.ts";
import { OrchestrationV2AppThread } from "./orchestration/thread.ts";
import {
  OrchestrationV2ThreadHandoff,
  ThreadHandoffOptionsResult,
} from "./orchestration/threadHandoff.ts";
import { OrchestrationV2SecretRequestField } from "./orchestration/turnItemParts.ts";
import { OrchestrationV2TurnItem, isTurnItemOfType } from "./orchestration/turnItems.ts";
import { OrchestrationV2WorkflowAgent } from "./orchestration/workflow.ts";
import { ServerProvider, ServerProviderWorkspaceSnapshot } from "./provider.ts";
import { ProviderAuthInteraction } from "./providerSetup.ts";
import {
  PullRequestCapabilities,
  PullRequestDetail,
  PullRequestViewerPermissions,
} from "./pullRequestDetail.ts";
import { PullRequestListEntry } from "./pullRequestList.ts";
import { RpcErrorRecord } from "./rpcErrors.ts";
import { ScheduledTask } from "./scheduledTask.ts";
import { ServerConfig, ServerSettings } from "./server.ts";
import {
  TerminalAttachInput,
  TerminalOpenInput,
  TerminalSessionSnapshot,
  TerminalSummary,
} from "./terminal.ts";
import { ThreadIssueKey, threadIssueKeysEqual } from "./threadIssues.ts";
import { VcsStatusLocalResult } from "./vcs.ts";
import { WorktreeSetupStageId } from "./worktreeSetup.ts";

const at = "2030-01-01T00:00:00.000Z";

it("recognizes the 0.1.17 capabilities and rejects malformed values", () => {
  const capabilities = [
    "worktreeLaunchWithoutBaseRef",
    "agentMcpServerUpdates",
    "windowsDrivePaths",
    "threadHandoffBlocked",
    "scheduledTaskSendMode",
    "gitLabIssueSummaries",
  ] as const;
  for (const name of capabilities) {
    expect(ExecutionEnvironmentCapabilities.shape[name].parse(true)).toBe(true);
    expect(ExecutionEnvironmentCapabilities.shape[name].safeParse("true").success).toBe(false);
  }
  for (const name of [
    "thread.previousTurn",
    "thread.nextTurn",
    "thread.recent.next",
    "thread.recent.previous",
    "thread.toggleRead",
  ]) {
    expect(KeybindingCommandInput.parse(name)).toBe(name);
  }
  expect(WorktreeSetupStageId.parse("check-project")).toBe("check-project");
});

it("decodes 0.1.17 config, settings and migration progress", () => {
  expect(ServerConfig.shape.homeDirectory.parse("/home/sample")).toBe("/home/sample");
  expect(ServerConfig.shape.pastedSecretFiles.safeParse("yes").success).toBe(false);
  const settings = {
    autoUpdateProviders: false,
    defaultSidebarRowLayout: { left: ["title"] },
    defaultSidebarRowLayoutSetAt: at,
    codexMcpToolApprovals: [
      {
        projectId: "sample-project",
        instanceId: "codex",
        server: "t3-code",
        tool: "sample-tool",
      },
    ],
  };
  expect(ServerSettings.parse(settings)).toEqual(settings);
  expect(
    ServerSettings.safeParse({ ...settings, defaultSidebarRowLayout: { left: 1 } }).success,
  ).toBe(false);
  expect(DatabaseMigrationProgress.parse({ current: 1, total: 2, long: true }).long).toBe(true);
});

it("decodes provider workspace, MCP startup, setup and pressure reports", () => {
  const failure = {
    name: "sample",
    canDisable: true,
    definedBy: "project",
    projectId: "sample-project",
    signIn: { threadId: "sample-thread", providerThreadId: "sample-provider-thread" },
  };
  expect(ServerProvider.shape.mcpStartupFailures.parse([failure])).toEqual([failure]);
  expect(ServerProvider.shape.investigatesCheckout.safeParse("yes").success).toBe(false);
  expect(ServerProviderWorkspaceSnapshot.shape.fallbackCwd.parse("/srv/sample")).toBe(
    "/srv/sample",
  );
  expect(
    ProviderAuthInteraction.parse({
      type: "browser",
      id: "sample",
      url: "https://provider.example.test/",
      requiresConsent: true,
      acceptsCallback: true,
      callbackKind: "code",
    }),
  ).toMatchObject({ callbackKind: "code" });
  expect(
    McpGatewayServers.parse({ enabled: true, servers: [], projectId: "sample-project" }).projectId,
  ).toBe("sample-project");
  expect(HostPressure.shape.macOSMemory.parse({ since: 1, agentBytes: null })).toEqual({
    since: 1,
    agentBytes: null,
  });
  expect(HostPressure.shape.macOSMemory.safeParse({ since: -1, agentBytes: 5 }).success).toBe(
    false,
  );
});

it("keeps whitespace in thread and terminal paths and rejects a blank path", () => {
  const cwd = "/srv/sample ";
  expect(OrchestrationV2AppThread.parse(makeAppThread({ worktreePath: cwd })).worktreePath).toBe(
    cwd,
  );
  expect(
    OrchestrationV2ThreadShell.parse(makeShellThread({ worktreePath: cwd })).worktreePath,
  ).toBe(cwd);
  for (const schema of [
    TerminalOpenInput.shape.cwd,
    TerminalAttachInput.shape.cwd,
    TerminalSessionSnapshot.shape.worktreePath,
    TerminalSummary.shape.worktreePath,
  ]) {
    expect(schema.parse(cwd)).toBe(cwd);
    expect(schema.safeParse("  ").success).toBe(false);
  }
});

it("reads group icons and compact shell quiet-run and handoff states", () => {
  const group = { id: "sample", name: "Sample", icon: { kind: "emoji", emoji: "⭐" } };
  expect(OrchestrationV2AppThread.parse(makeAppThread({ group })).group).toEqual(group);
  const thread = {
    id: "sample-thread",
    projectId: "sample-project",
    title: "Sample",
    modelSelection: { instanceId: "codex", model: "sample-model" },
    createdAt: at,
  };
  const frame = { compactShell: true, kind: "thread.updated", sequence: 7, location: "active" };
  const quiet = OrchestrationV2ShellStreamItem.parse({ ...frame, thread });
  expect(quiet).toMatchObject({ thread: { latestRunQuiet: false } });
  expect(quiet).not.toHaveProperty("thread.handoffBlocked");
  expect(
    OrchestrationV2ShellStreamItem.parse({
      ...frame,
      thread: { ...thread, latestRunQuiet: true, handoffBlocked: true },
    }),
  ).toMatchObject({ thread: { latestRunQuiet: true, handoffBlocked: true } });
});

it("types stock file operations and command descriptions within existing turn item cases", () => {
  const change = { fileName: "sample.txt", operation: "move" };
  const file = OrchestrationV2TurnItem.parse(makeTurnItem("file_change", change));
  const command = OrchestrationV2TurnItem.parse(
    makeTurnItem("command_execution", {
      input: "git status",
      description: "Check status",
    }),
  );
  if (!isTurnItemOfType(file, "file_change") || !isTurnItemOfType(command, "command_execution")) {
    throw new Error("Expected known file and command rows");
  }
  expect(file.operation).toBe("move");
  expect(command.description).toBe("Check status");
  expect(file).not.toHaveProperty("diffStr");
  expect(
    OrchestrationV2TurnItem.safeParse(makeTurnItem("file_change", { ...change, operation: 1 }))
      .success,
  ).toBe(false);
});

it("keeps the history gap and linked snapshot revision on typed snapshots", () => {
  const snapshot = {
    snapshotSequence: 4,
    projection: makeProjection(),
    historyGapCursor: "sample-gap",
  };
  expect(OrchestrationV2ThreadDetailSnapshot.parse(snapshot).historyGapCursor).toBe("sample-gap");
  expect(
    OrchestrationV2ThreadStreamItem.parse({
      ...snapshot,
      kind: "snapshot",
      snapshotHash: "sample-revision",
    }),
  ).toMatchObject({ historyGapCursor: "sample-gap", snapshotHash: "sample-revision" });
  expect(
    OrchestrationV2ThreadStreamItem.safeParse({
      ...snapshot,
      kind: "snapshot",
      historyGapCursor: " ",
    }).success,
  ).toBe(false);
});

it("validates metadata on conversation, history, workflow and request records", () => {
  const mediaSizes = { "sample.png": { width: 300, height: 200 } };
  expect(OrchestrationV2ConversationMessage.shape.mediaSizes.parse(mediaSizes)).toEqual(mediaSizes);
  expect(OrchestrationV2HistoricalMessage.shape.usageLimitResume.parse(true)).toBe(true);
  expect(OrchestrationV2HistoricalMessage.shape.compactionCommand.parse(false)).toBe(false);
  expect(
    OrchestrationV2PlanArtifact.parse({
      id: "plan-1",
      threadId: "thread-1",
      runId: null,
      nodeId: "sample-node",
      status: "draft",
      kind: "todo_list",
      steps: [],
      reportedByRunId: "run-2",
    }),
  ).toMatchObject({ reportedByRunId: "run-2" });
  expect(OrchestrationV2Subagent.shape.parked.safeParse(false).success).toBe(false);
  expect(OrchestrationV2WorkflowAgent.shape.stopped.parse(true)).toBe(true);
  expect(OrchestrationV2WorkflowAgent.shape.cached.parse(true)).toBe(true);
  expect(
    OrchestrationV2SecretRequestField.parse({ name: "sample", label: "Sample", optional: true })
      .optional,
  ).toBe(true);
  expect(ProviderApprovalOption.shape.scope.safeParse("environment").success).toBe(false);
});

it("decodes Scratch handoff options and the departing Scratch reference", () => {
  expect(ThreadHandoffOptionsResult.parse({ options: [], scratch: true }).scratch).toBe(true);
  expect(
    OrchestrationV2ThreadHandoff.parse({
      state: "departing",
      handoffId: "sample",
      environmentId: "sample-environment",
      label: "Sample",
      sentScratch: "sample-reference",
    }),
  ).toMatchObject({ sentScratch: "sample-reference" });
});

it("decodes forge and editor updates and matches case-insensitive issue keys", () => {
  expect(VcsStatusLocalResult.shape.headSha.parse("abc123")).toBe("abc123");
  expect(
    GitActionProgressEvent.parse({
      actionId: "sample-action",
      action: "push",
      cwd: "/srv/sample",
      kind: "phase_started",
      phase: "push",
      label: "Push",
      createdBranch: "sample-branch",
    }),
  ).toMatchObject({ createdBranch: "sample-branch" });
  expect(PullRequestCapabilities.shape.artifacts.parse(true)).toBe(true);
  expect(PullRequestListEntry.shape.viewer.parse("sample-user")).toBe("sample-user");
  expect(PullRequestViewerPermissions.shape.approvalAdvisory.parse(true)).toBe(true);
  expect(PullRequestDetail.shape.reviewDecision.parse(null)).toBeNull();
  expect(ThreadPullRequestLink.shape.reviewTarget.parse(true)).toBe(true);
  expect(ThreadPullRequestWatch.shape.pushedAt.parse(at)).toBe(at);
  expect(ThreadPullRequestWatch.shape.stoppedAt.parse(at)).toBe(at);
  const error = {
    _tag: "ExternalLauncherNoDesktopSessionError",
    editor: "file-manager",
    target: "/srv/sample",
  };
  expect(RpcErrorRecord.parse(error)).toMatchObject(error);
  const issue = ThreadIssueKey.parse({
    tracker: "linear",
    host: "linear.example.test",
    scope: "sample",
    key: "ENG-7",
  });
  expect(threadIssueKeysEqual(issue, { ...issue, key: "eng-7" })).toBe(true);
});

it("validates optional scheduled delivery state and leaves old records compatible", () => {
  expect(ScheduledTask.shape.sendMode.parse("auto")).toBe("auto");
  expect(ScheduledTask.shape.sendMode.parse(undefined)).toBeUndefined();
  expect(ScheduledTask.shape.lastRunQueued.parse(true)).toBe(true);
  expect(ScheduledTask.shape.lastRunInProgress.safeParse("true").success).toBe(false);
});
