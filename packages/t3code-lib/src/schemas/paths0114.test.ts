import { expect, it } from "vite-plus/test";
import { makeTurnItem } from "../../test/support/threadFixtures.ts";
import { AcpRegistrySession } from "./acpRegistry.ts";
import { RepositoryIdentityLocator } from "./environment.ts";
import { OrchestrationV2TurnItem } from "./orchestration/turnItems.ts";
import { ProjectAddedFolder, ProjectTrackedFolder } from "./projectTrackedFolders.ts";
import { ProjectContentMatch, ProjectEntry, ProjectMutation } from "./projects.ts";
import { PullRequestDiffResult, PullRequestReviewGuideStop } from "./pullRequestDiff.ts";
import { PullRequestReviewThread } from "./pullRequestParts.ts";
import { SourceControlPublishRepositoryResult } from "./sourceControl.ts";
import { EnvironmentSpeechModelLinkRequest } from "./speech.ts";
import { UsageBucket, UsageSourceFingerprint } from "./usage.ts";
import {
  VcsCreateRefInput,
  VcsCreateWorktreeInput,
  VcsInitInput,
  VcsListRefsInput,
  VcsPullInput,
  VcsRef,
  VcsRefreshStatusInput,
  VcsRemoveWorktreeInput,
  VcsStatusInput,
  VcsStatusSubscriptionInput,
  VcsSwitchRefInput,
  VcsWorktree,
} from "./vcs.ts";
import {
  TaskFolderRepository,
  WorkspaceAddTaskFolderRepositoryInput,
  WorkspaceFolder,
} from "./workspaceFolders.ts";

const path = " /sample/path ";

it.each([
  ["tracked project folder", ProjectTrackedFolder.shape.path],
  ["added project folder", ProjectAddedFolder.shape.path],
  ["workspace folder", WorkspaceFolder.shape.path],
  ["task folder repository", TaskFolderRepository.shape.repositoryPath],
  ["task folder worktree", TaskFolderRepository.shape.worktreePath],
  ["repository added to task folder", WorkspaceAddTaskFolderRepositoryInput.shape.repositoryPath],
  ["ACP cwd", AcpRegistrySession.shape.cwd],
  ["usage bucket source", UsageBucket.shape.sourcePath],
  ["usage source home", UsageSourceFingerprint.shape.resolvedHomePath],
  ["speech model link", EnvironmentSpeechModelLinkRequest.shape.path],
  ["VCS ref worktree", VcsRef.shape.worktreePath],
  ["VCS worktree", VcsWorktree.shape.path],
  ["VCS status cwd", VcsStatusInput.shape.cwd],
  ["VCS status subscription cwd", VcsStatusSubscriptionInput.shape.cwd],
  ["VCS pull cwd", VcsPullInput.shape.cwd],
  ["VCS init cwd", VcsInitInput.shape.cwd],
  ["VCS status refresh cwd", VcsRefreshStatusInput.shape.cwd],
  ["VCS list refs cwd", VcsListRefsInput.shape.cwd],
  ["VCS create worktree cwd", VcsCreateWorktreeInput.shape.cwd],
  ["VCS remove worktree cwd", VcsRemoveWorktreeInput.shape.cwd],
  ["VCS remove worktree path", VcsRemoveWorktreeInput.shape.path],
  ["VCS create ref cwd", VcsCreateRefInput.shape.cwd],
  ["VCS switch ref cwd", VcsSwitchRefInput.shape.cwd],
] as const)("%s preserves edge whitespace and requires nonblank text", (_name, schema) => {
  expect(schema.parse(path)).toBe(path);
  expect(schema.safeParse(" ").success).toBe(false);
  expect(schema.safeParse(42).success).toBe(false);
});

it.each([
  ["project entry", ProjectEntry.shape.path],
  ["project content match", ProjectContentMatch.shape.path],
  ["pull request review thread", PullRequestReviewThread.shape.path],
  ["pull request guide excerpt", PullRequestReviewGuideStop.shape.excerpts.element.shape.path],
  ["pull request guide file", PullRequestReviewGuideStop.shape.files.element.shape.path],
  ["pull request guide note", PullRequestReviewGuideStop.shape.notes.element.shape.path],
  [
    "omitted pull request file",
    PullRequestDiffResult.shape.omittedFileStats.unwrap().element.shape.path,
  ],
] as const)("%s preserves any nonempty filename", (_name, schema) => {
  expect(schema.parse(path)).toBe(path);
  expect(schema.parse(" ")).toBe(" ");
  expect(schema.safeParse("").success).toBe(false);
  expect(schema.safeParse(42).success).toBe(false);
});

it("untracks exact paths and validates each ACP additional directory", () => {
  const project = { type: "project.update", commandId: "sample-command", projectId: "sample" };
  expect(ProjectMutation.parse({ ...project, untrackFolders: [path] })).toMatchObject({
    untrackFolders: [path],
  });
  expect(ProjectMutation.safeParse({ ...project, untrackFolders: [" "] }).success).toBe(false);
  expect(AcpRegistrySession.shape.additionalDirectories.parse([path])).toEqual([path]);
  expect(AcpRegistrySession.shape.additionalDirectories.safeParse([" "]).success).toBe(false);
});

it("preserves exact file change names including whitespace-only names", () => {
  const change = makeTurnItem("file_change", { fileName: path });
  expect(OrchestrationV2TurnItem.parse(change)).toMatchObject({ fileName: path });
  expect(OrchestrationV2TurnItem.parse({ ...change, fileName: " " })).toMatchObject({
    fileName: " ",
  });
  expect(OrchestrationV2TurnItem.safeParse({ ...change, fileName: "" }).success).toBe(false);
});

it.each([
  ["repository identity", RepositoryIdentityLocator.shape.remoteName],
  ["source-control publish result", SourceControlPublishRepositoryResult.shape.remoteName],
] as const)("%s strips ASCII padding and preserves Unicode whitespace", (_name, remoteName) => {
  expect(remoteName.parse(" \u00a0origin\u00a0 ")).toBe("\u00a0origin\u00a0");
  expect(remoteName.safeParse(" ").success).toBe(false);
});
