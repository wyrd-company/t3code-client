import { describe, expect, it } from "vite-plus/test";
import { rpcMethods } from "../rpc/registry.ts";
import { httpRoutes } from "../http/registry.ts";
import { AcpRegistryListSessionsResult } from "./acpRegistry.ts";
import { AssetCreateUrlResult, AssetResource } from "./assets.ts";
import { FilesystemBrowseResult } from "./filesystem.ts";
import { GitActionProgressEvent } from "./git.ts";
import { IssueCandidates } from "./issueOperations.ts";
import { IssueCapabilities, IssueComment, IssueDetail } from "./issueRecords.ts";
import { IssueTrackerConnection } from "./issueTrackers.ts";
import { OrchestrationV2UserInputQuestion } from "./orchestration/messages.ts";
import { OrchestrationV2ThreadHistoryPage } from "./orchestration/projection.ts";
import { OrchestrationV2ProviderGoal } from "./orchestration/providerState.ts";
import { OrchestrationV2ThreadOpens } from "./orchestration/thread.ts";
import { PreviewViewerMessage } from "./previewViewer.ts";
import { ProjectReadFileResult } from "./projects.ts";
import { ServerProviderUsageLimits } from "./provider.ts";
import { ProviderInstanceConfig } from "./providerInstance.ts";
import { PullRequestCommit } from "./pullRequestParts.ts";
import { AcpRegistryOperationError } from "./rpcErrors/server.ts";
import { OrchestrationV2ThreadLaunchError } from "./rpcErrors/orchestration.ts";
import { SourceControlProviderError } from "./rpcErrors/vcs.ts";
import { isWebhookDedupeTemplate } from "./scheduledTaskSchedule.ts";
import { UsageLimitSourceSnapshot } from "./usageLimitSources.ts";
import { VcsStatusRemoteResult } from "./vcs.ts";
import { WorkflowRunDetail } from "./workflow.ts";
import { applyWorkflowRunsUpdate, type WorkflowQuestion } from "./workflow.ts";
import { WorkspaceFolder } from "./workspaceFolders.ts";
import { WorktreeSetupSnapshot } from "./worktreeSetup.ts";

const cwd = "/sample/workspace ";
const file = " file.txt ";
const scope = { projectId: "project-sample", tracker: "jira", scope: "sample" };

describe("existing operations on stock 0.1.14", () => {
  it("preserves paths while validating the method-specific length and whitespace rules", () => {
    const longPath = "/" + "sample/".repeat(560) + file;
    expect(rpcMethods["filesystem.getMetadata"].payload.parse({ paths: [longPath] }).paths).toEqual(
      [longPath],
    );
    expect(
      rpcMethods["filesystem.getMetadata"].payload.safeParse({ paths: [" ".repeat(5)] }).success,
    ).toBe(false);
    expect(
      rpcMethods["filesystem.browse"].payload.parse({ cwd, partialPath: " file " }),
    ).toMatchObject({ cwd, partialPath: "file" });
    expect(
      FilesystemBrowseResult.parse({
        parentPath: cwd,
        entries: [{ name: " ", fullPath: cwd + "/ " }],
      }).entries[0]?.name,
    ).toBe(" ");
    for (const method of [rpcMethods["projects.readFile"], rpcMethods["projects.writeFile"]]) {
      expect(method.payload.parse({ cwd, relativePath: longPath, contents: "" }).relativePath).toBe(
        longPath,
      );
      expect(
        method.payload.safeParse({ cwd, relativePath: "x".repeat(4097), contents: "" }).success,
      ).toBe(false);
    }
    expect(
      rpcMethods["projects.listEntries"].payload.parse({ cwd, directoryPath: " " }).directoryPath,
    ).toBe(" ");
    expect(rpcMethods["review.getDiffPreview"].payload.parse({ cwd }).cwd).toBe(cwd);
    expect(rpcMethods["shell.openInEditor"].payload.parse({ cwd: " ", editor: "devin" }).cwd).toBe(
      " ",
    );
    expect(rpcMethods["vcs.listRefs"].payload.parse({ cwd, query: " \u00a0feature " }).query).toBe(
      "\u00a0feature",
    );
    expect(
      rpcMethods["vcs.listRefs"].payload.safeParse({ cwd, query: "x".repeat(4097) }).success,
    ).toBe(false);
  });

  it("validates existing Git action guards and the branch reported on failure", () => {
    const action = { actionId: "sample-action", cwd, action: "commit" };
    const payload = rpcMethods["git.runStackedAction"].payload;
    expect(payload.parse({ ...action, expectedBranch: " main " })).toMatchObject({
      cwd,
      expectedBranch: "main",
    });
    expect(payload.safeParse({ ...action, expectedBranch: 42 }).success).toBe(false);
    const failure = { ...action, kind: "action_failed", phase: "commit", message: "No commit" };
    expect(GitActionProgressEvent.parse({ ...failure, createdBranch: "sample" })).toMatchObject({
      createdBranch: "sample",
    });
    expect(GitActionProgressEvent.safeParse({ ...failure, createdBranch: 42 }).success).toBe(false);
  });

  it("accepts long opaque ACP cursors and keeps legacy replies working", () => {
    const input = rpcMethods["server.listAcpRegistrySessions"].payload;
    const page = {
      sessions: [],
      nextCursor: null,
      canLoad: true,
      canResume: true,
      canDelete: true,
    };
    const cursor = "x".repeat(65_536);
    expect(input.parse({ projectId: scope.projectId, instanceId: "sample", cursor }).cursor).toBe(
      cursor,
    );
    expect(
      input.safeParse({ projectId: scope.projectId, instanceId: "sample", cursor: cursor + "x" })
        .success,
    ).toBe(false);
    expect(AcpRegistryListSessionsResult.parse(page)).toEqual(page);
    expect(
      AcpRegistryListSessionsResult.parse({ ...page, longNextCursor: cursor }).longNextCursor,
    ).toBe(cursor);
    expect(AcpRegistryListSessionsResult.safeParse({ ...page, longNextCursor: 42 }).success).toBe(
      false,
    );
  });

  it("validates the issue candidate search, comment audience, and tracker credential fields", () => {
    const query = rpcMethods["issues.candidates"].payload;
    expect(query.parse({ ...scope, query: "sample user" }).query).toBe("sample user");
    expect(query.safeParse({ ...scope, query: "x".repeat(321) }).success).toBe(false);
    const comment = rpcMethods["issues.comment"].payload;
    const body = { ...scope, key: "sample-1", body: "Sample reply" };
    expect(comment.parse({ ...body, audience: "public" }).audience).toBe("public");
    expect(comment.parse(body)).not.toHaveProperty("audience");
    expect(comment.safeParse({ ...body, audience: "private" }).success).toBe(false);
    const connect = rpcMethods["issueTrackers.connect"].payload;
    const credential = { tracker: "jira", token: "sample-token" };
    expect(connect.parse({ ...credential, fields: { site: " sample.invalid " } }).fields).toEqual({
      site: "sample.invalid",
    });
    expect(connect.safeParse({ ...credential, fields: { site: false } }).success).toBe(false);
  });

  it("types the asset document binding and the preview setup message", () => {
    const attachment = { _tag: "attachment", attachmentId: "sample", renderIntent: "mcp-app" };
    expect(
      AssetResource.parse({
        ...attachment,
        mcpAppDocumentId: "11111111-2222-4333-8444-555555555555",
      }),
    ).toMatchObject({ mcpAppDocumentId: expect.any(String) });
    expect(AssetResource.safeParse({ ...attachment, mcpAppDocumentId: "sample" }).success).toBe(
      false,
    );
    const setup = { type: "hostSetup", need: "libraries", command: "sample command" };
    expect(PreviewViewerMessage.parse(setup)).toEqual(setup);
    expect(PreviewViewerMessage.safeParse({ ...setup, command: 42 }).success).toBe(false);
  });

  it("validates opt-in config and history options without changing the defaults", () => {
    const subscribe = rpcMethods.subscribeServerConfig.payload;
    expect(subscribe.parse({})).toEqual({});
    expect(subscribe.parse({ omitKeybindings: true }).omitKeybindings).toBe(true);
    expect(subscribe.safeParse({ omitKeybindings: "true" }).success).toBe(false);
    const refresh = rpcMethods["server.refreshProviders"].payload;
    expect(refresh.parse({ limitsOnly: true }).limitsOnly).toBe(true);
    expect(refresh.safeParse({ limitsOnly: "true" }).success).toBe(false);
    const history = httpRoutes["orchestration.threadHistoryPage"].input;
    const request = { params: { threadId: "sample" }, query: { cursor: "sample-cursor" } };
    expect(history.parse(request)).toEqual(request);
    const detached = { ...request.query, throughEntryId: "sample-entry", detach: "1" };
    expect(history.parse({ ...request, query: detached }).query.detach).toBe("1");
    expect(history.safeParse({ ...request, query: { ...detached, detach: "yes" } }).success).toBe(
      false,
    );
  });

  it("accepts object keys with spaces in webhook dedupe templates", () => {
    expect(isWebhookDedupeTemplate("sample:{{ body.order number }}:{{request}}")).toBe(true);
    expect(isWebhookDedupeTemplate("{{ body..sample }}")).toBe(false);
    expect(isWebhookDedupeTemplate("{{ body.sample }}{{ environment.name }}")).toBe(false);
  });
});

describe("optional fields from stock 0.1.14", () => {
  it.each([
    ["signed asset proof", AssetCreateUrlResult.shape.mcpAppDocumentProof, "sample-proof", 42],
    ["read-only file", ProjectReadFileResult.shape.readOnly, true, "true"],
    ["issue internal note", IssueComment.shape.internal, true, "true"],
    ["issue internal comment support", IssueCapabilities.shape.internalComments, true, "true"],
    ["default internal comments", IssueDetail.shape.commentAudiences, true, "true"],
    ["missing issue comments", IssueDetail.shape.commentsUnavailable, true, "true"],
    ["assignee search", IssueCandidates.shape.assigneeSearch, true, "true"],
    [
      "saved tracker fields",
      IssueTrackerConnection.shape.fields,
      { site: "sample.invalid" },
      { site: 42 },
    ],
    ["provider usage access", ProviderInstanceConfig.shape.usageAccess, "denied", "unknown"],
    ["usage limits consent", ServerProviderUsageLimits.shape.needsUsageAccess, true, false],
    ["unread providers", UsageLimitSourceSnapshot.shape.unreadProviders, ["sample"], [42]],
    ["repository reference revision", VcsStatusRemoteResult.shape.refsRevision, 1, -1],
    ["usable Git folder", WorkspaceFolder.shape.hasCommits, false, 1],
    ["checkout attempt", WorktreeSetupSnapshot.shape.attemptId, "sample-attempt", false],
    ["commit file count", PullRequestCommit.shape.changedFiles, 1, -1],
    ["forge refusal", SourceControlProviderError.shape.reason, "unauthenticated", 42],
    ["imported thread on error", AcpRegistryOperationError.shape.threadId, "sample", 42],
    ["launch ID already taken", OrchestrationV2ThreadLaunchError.shape.threadIdTaken, true, false],
    ["detached history page", OrchestrationV2ThreadHistoryPage.shape.detached, true, false],
    [
      "earlier human message",
      OrchestrationV2ThreadHistoryPage.shape.hasEarlierUserMessage,
      true,
      false,
    ],
    ["multi-select minimum", OrchestrationV2UserInputQuestion.shape.minSelections, 2, 0],
    ["thread open score time", OrchestrationV2ThreadOpens.shape.scoredAt, 12, "12"],
    ["goal resumes on wake", OrchestrationV2ProviderGoal.shape.resumeOnWake, true, false],
    ["workflow detail questions", WorkflowRunDetail.shape.questions, [], false],
  ] as const)("validates %s", (_label, schema, value, invalid) => {
    expect(schema.parse(undefined)).toBeUndefined();
    expect(schema.parse(value)).toEqual(value);
    expect(schema.safeParse(invalid).success).toBe(false);
  });
});

it("clears the workflow omission count and orders questions like a full server snapshot", () => {
  const askedAt = "2030-01-01T00:00:00Z";
  const question = (runId: string, name: string): WorkflowQuestion => ({
    runId,
    name,
    askedAt,
    request: { title: "Continue?", choices: [] },
    thread: null,
  });
  const update = {
    _tag: "changed" as const,
    runs: [],
    removed: [],
    questions: [question("run-1", "b"), question("run-1", "a")],
    closed: [],
  };
  const original = {
    workflows: [],
    runs: [],
    questions: [question("run-2", "a")],
    unlisted: { runs: 5, questions: 2 },
  };
  const next = applyWorkflowRunsUpdate(original, update);
  expect(next.questions).toEqual([
    question("run-1", "a"),
    question("run-1", "b"),
    question("run-2", "a"),
  ]);
  expect(next).not.toHaveProperty("unlisted");
  const unlisted = { runs: 1, questions: 2 };
  expect(applyWorkflowRunsUpdate(next, { ...update, unlisted }).unlisted).toEqual(unlisted);
});
