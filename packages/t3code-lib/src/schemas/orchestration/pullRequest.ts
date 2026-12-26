// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import {
  GitRefName,
  IsoDateTime,
  NonNegativeInt,
  PositiveInt,
  ProjectId,
  TrimmedNonEmptyString,
  forwardCompatibleLiteral,
} from "../common.ts";

/** Mirrors `packages/contracts/src/threadPullRequest.ts` and the parts of `pullRequest.ts` it uses. */
export const ThreadLinkedPullRequest = z.looseObject({
  projectId: ProjectId,
  repository: TrimmedNonEmptyString,
  number: PositiveInt,
  url: TrimmedNonEmptyString,
});
export type ThreadLinkedPullRequest = z.infer<typeof ThreadLinkedPullRequest>;

export const ThreadPullRequestKey = z.looseObject({
  host: TrimmedNonEmptyString,
  repository: TrimmedNonEmptyString,
  number: PositiveInt,
});
export type ThreadPullRequestKey = z.infer<typeof ThreadPullRequestKey>;
export const ThreadPullRequestLinkSource = forwardCompatibleLiteral([
  "manual",
  "created",
  "agent",
  "stack",
  "stack-dismissed",
]);
export type ThreadPullRequestLinkSource = z.infer<typeof ThreadPullRequestLinkSource>;
export const PullRequestActor = z.looseObject({
  isBot: z.boolean().optional(),
  login: TrimmedNonEmptyString,
  name: z.string().nullable(),
  avatarUrl: z.string().nullable(),
});
export type PullRequestActor = z.infer<typeof PullRequestActor>;
export const PullRequestChecksState = forwardCompatibleLiteral(["passing", "failing", "pending"]);
export type PullRequestChecksState = z.infer<typeof PullRequestChecksState>;
export const PullRequestMergeability = forwardCompatibleLiteral([
  "mergeable",
  "conflicting",
  "unknown",
]);
export type PullRequestMergeability = z.infer<typeof PullRequestMergeability>;
export const PullRequestReviewDecision = forwardCompatibleLiteral([
  "approved",
  "changes-requested",
  "review-required",
]);
export type PullRequestReviewDecision = z.infer<typeof PullRequestReviewDecision>;
export const PullRequestState = forwardCompatibleLiteral(["open", "closed", "merged"]);
export type PullRequestState = z.infer<typeof PullRequestState>;
export const ThreadPullRequestSnapshot = z.looseObject({
  state: PullRequestState,
  title: TrimmedNonEmptyString,
  headBranch: GitRefName,
  baseBranch: GitRefName,
  isDraft: z.boolean(),
  updatedAt: IsoDateTime.nullable(),
  syncedAt: IsoDateTime,
  closedAt: z.string().nullable().optional(),
  mergedAt: z.string().nullable().optional(),
  author: PullRequestActor.nullable().optional(),
  additions: NonNegativeInt.optional(),
  deletions: NonNegativeInt.optional(),
  changedFiles: NonNegativeInt.optional(),
  reviewDecision: PullRequestReviewDecision.nullable().optional(),
  checksState: PullRequestChecksState.nullable().optional(),
  mergeability: PullRequestMergeability.optional(),
  rebaseRequired: z.boolean().optional(),
});
export type ThreadPullRequestSnapshot = z.infer<typeof ThreadPullRequestSnapshot>;
export const ThreadPullRequestStackLayer = z.looseObject({
  number: PositiveInt,
  headBranch: GitRefName,
  state: PullRequestState,
});
export type ThreadPullRequestStackLayer = z.infer<typeof ThreadPullRequestStackLayer>;
export const ThreadPullRequestStack = z.looseObject({
  kind: z.literal("native"),
  id: TrimmedNonEmptyString,
  number: PositiveInt,
  url: TrimmedNonEmptyString,
  base: GitRefName,
  layers: z.array(ThreadPullRequestStackLayer),
});
export type ThreadPullRequestStack = z.infer<typeof ThreadPullRequestStack>;
/** Present while the server watches the pull request for its thread. */
export const ThreadPullRequestWatch = z.looseObject({
  until: forwardCompatibleLiteral(["merged"]).optional(),
  startedAt: IsoDateTime,
  requestedAt: IsoDateTime.optional(),
  headSha: TrimmedNonEmptyString.nullable(),
  failedChecks: z.array(TrimmedNonEmptyString),
  passed: z.boolean(),
  passedChecks: z.array(TrimmedNonEmptyString).default([]),
  /** Checks still pending when required ones passed early, owed one wake once all settle. */
  owedChecks: z.array(TrimmedNonEmptyString).optional(),
  /** Approval holds keyed by workflow run URL, or check name when no run URL is known. */
  awaitingApproval: z.array(TrimmedNonEmptyString).optional(),
  /** Legacy watch field reported by older servers. */
  approvalAnnounced: z.boolean().optional(),
  remarksThrough: IsoDateTime,
  remarkIds: z.array(TrimmedNonEmptyString),
  reportedPreMergeFailures: z
    .looseObject({ remarkId: TrimmedNonEmptyString, digest: TrimmedNonEmptyString })
    .optional(),
  conflicting: z.boolean(),
  rebaseRequired: z.boolean().optional(),
  /** The last merge queue removal seen; null after an empty read, absent before the first read. */
  mergeQueueRemovalId: TrimmedNonEmptyString.nullable().optional(),
  wakes: NonNegativeInt,
  /** What is already on the pull request is recorded, not reported, until the first full read. */
  awaitingBaseline: forwardCompatibleLiteral(["all", "checks"]).optional(),
  /** When the head was first read without any check. Null once a check showed up or the agent was told. */
  checksAwaitedSince: IsoDateTime.nullable().optional(),
  /** The host was still running checks on the head at the last read; only then the thread waits. */
  checksPending: z.boolean().optional(),
  checksExpected: z.boolean().optional(),
  pushedAt: IsoDateTime.optional(),
  stoppedAt: IsoDateTime.optional(),
});
export type ThreadPullRequestWatch = z.infer<typeof ThreadPullRequestWatch>;

export const PullRequestWatchUntil = z.enum(["checks", "merged"]);
export type PullRequestWatchUntil = z.infer<typeof PullRequestWatchUntil>;
export const ThreadPullRequestLink = z.looseObject({
  reviewTarget: z.boolean().optional(),
  ...ThreadPullRequestKey.shape,
  url: TrimmedNonEmptyString,
  /** Browser or clone URL supplied by the server; older links can omit it. */
  repositoryWebUrl: TrimmedNonEmptyString.optional(),
  source: ThreadPullRequestLinkSource,
  linkedAt: IsoDateTime,
  snapshot: ThreadPullRequestSnapshot.nullable(),
  stack: ThreadPullRequestStack.nullable(),
  watch: ThreadPullRequestWatch.optional(),
  /** The last watch as it ended; older links can omit it. */
  endedWatch: ThreadPullRequestWatch.optional(),
});
export type ThreadPullRequestLink = z.infer<typeof ThreadPullRequestLink>;
