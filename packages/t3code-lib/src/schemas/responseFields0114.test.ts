import { expect, it } from "vite-plus/test";
import { makeTurnItem } from "../../test/support/threadFixtures.ts";
import { StandaloneIssueTrackerDescriptor } from "./issueTrackers.ts";
import {
  ThreadPullRequestLinkSyncCommand,
  ThreadPullRequestWatchCommand,
} from "./orchestration/commands/pullRequest.ts";
import { OrchestrationV2TurnItem } from "./orchestration/turnItems.ts";
import { PullRequestListResult, PullRequestListStatsResult } from "./pullRequestList.ts";
import { ServerSettings } from "./server.ts";
import { ServerSettingsPatch } from "./settingsPatch.ts";
import { UsageSummary, UsageSummaryInput } from "./usage.ts";
import { WorkflowRun } from "./workflow.ts";

const at = "2030-01-01T00:00:00Z";

it.each([
  [
    "forge host on pull request stats",
    PullRequestListStatsResult.shape.stats.element.shape.host,
    "forge.invalid",
    42,
  ],
  [
    "pull request list error reason",
    PullRequestListResult.shape.errors.element.shape.reason,
    "forbidden",
    42,
  ],
  ["maximum usage cache age", UsageSummaryInput.shape.maxStaleMs, 1_000, -1],
  [
    "provider display-name migration",
    ServerSettings.shape.providerDisplayNamesMigrated,
    true,
    "true",
  ],
  ["star prompt status", ServerSettings.shape.githubStarPromptDismissed, true, "true"],
  ["star prompt settings patch", ServerSettingsPatch.shape.githubStarPromptDismissed, false, 0],
  [
    "workflow run progress",
    WorkflowRun.shape.progress,
    {
      done: 1,
      failed: 0,
      step: { name: "sample", kind: "agent", status: "running", startedAt: at },
    },
    { done: 1, failed: 0, step: {} },
  ],
  [
    "pull request sync URL",
    ThreadPullRequestLinkSyncCommand.shape.url,
    "https://forge.invalid/sample/pull/7",
    false,
  ],
  [
    "pull request ended-watch guard",
    ThreadPullRequestWatchCommand.shape.expectedEndedWatch,
    at,
    42,
  ],
  [
    "tracker credential fields",
    StandaloneIssueTrackerDescriptor.shape.credential.shape.fields,
    [{ key: "site", label: "Site", placeholder: null }],
    [{ key: "site", label: "Site" }],
  ],
] as const)("validates optional %s", (_name, schema, value, invalid) => {
  expect(schema.parse(undefined)).toBeUndefined();
  expect(schema.parse(value)).toEqual(value);
  expect(schema.safeParse(invalid).success).toBe(false);
});

it("keeps valid usage access requests and drops malformed rows", () => {
  const request = {
    instanceId: "sample",
    driver: "codex",
    provider: "codex",
    paths: ["/sample/usage"],
  };
  const { accessRequests } = UsageSummary.shape;
  expect(accessRequests.parse(undefined)).toBeUndefined();
  expect(accessRequests.parse([request, { ...request, paths: [42] }])).toEqual([request]);
  expect(accessRequests.safeParse("invalid").success).toBe(false);
});

it("validates truncation on notification timeline items", () => {
  const notification = makeTurnItem("notification", {
    source: { kind: "system" },
    outcome: "completed",
    summary: "Sample notification",
    detail: "Sample detail",
  });
  expect(OrchestrationV2TurnItem.parse(notification)).not.toHaveProperty("detailTruncated");
  expect(OrchestrationV2TurnItem.parse({ ...notification, detailTruncated: true })).toMatchObject({
    detailTruncated: true,
  });
  expect(
    OrchestrationV2TurnItem.safeParse({ ...notification, detailTruncated: "true" }).success,
  ).toBe(false);
});

it("validates whether the MCP sign-in notice was requested", () => {
  const notice = makeTurnItem("system_notice", { message: "Sign in" });
  const server = "sample";
  expect(OrchestrationV2TurnItem.parse({ ...notice, mcpSignIn: { server } })).toMatchObject({
    mcpSignIn: { server },
  });
  const mcpSignIn = { server, requested: true };
  expect(OrchestrationV2TurnItem.parse({ ...notice, mcpSignIn })).toMatchObject({ mcpSignIn });
  expect(
    OrchestrationV2TurnItem.safeParse({ ...notice, mcpSignIn: { server, requested: false } })
      .success,
  ).toBe(false);
});
