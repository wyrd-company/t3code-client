// ---
// relationships:
//   implements: library
// ---
/**
 * Mirrors the results of `packages/contracts/src/pullRequest.ts` that read one pull
 * request: what the host can do, what the viewer can do, and the detail built on them.
 * A result stays open, so a newer server's values decode.
 */
import { z } from "zod";
import {
  GitRefName,
  IsoDateTime,
  NonNegativeInt,
  PositiveInt,
  ProjectId,
  ThreadId,
  TrimmedNonEmptyString,
  forwardCompatibleArray,
  forwardCompatibleLiteral,
} from "./common.ts";
import {
  PullRequestAction,
  PullRequestActor,
  PullRequestCheck,
  PullRequestChecksState,
  PullRequestComment,
  PullRequestCommit,
  PullRequestLabel,
  PullRequestMergeMethod,
  PullRequestMergeQueueRemoval,
  PullRequestMergeability,
  PullRequestOverviewThread,
  PullRequestReaction,
  PullRequestReferenceSigil,
  PullRequestReviewDecision,
  PullRequestReviewThread,
  PullRequestReviewVerdict,
  PullRequestStackMembership,
  PullRequestState,
  PullRequestThreadComment,
  PullRequestUpdateMethod,
  PullRequestVisibility,
} from "./pullRequestParts.ts";
import { SourceControlProviderKind } from "./vcs.ts";

/** What the host can do. A capability that a provider does not name is one it does not offer. */
export const PullRequestCapabilities = z.looseObject({
  diff: z.boolean(),
  comment: z.boolean(),
  actions: forwardCompatibleArray(PullRequestAction),
  mergeMethods: forwardCompatibleArray(PullRequestMergeMethod),
  deleteBranch: z.boolean().optional(),
  updateMethods: forwardCompatibleArray(PullRequestUpdateMethod).optional(),
  search: z.boolean(),
  reactions: z.boolean().optional(),
  viewedFiles: forwardCompatibleLiteral(["host", "environment"]).optional(),
  review: z.looseObject({
    inlineComment: z.boolean(),
    /** Absent means that an inline comment covers one line. */
    rangeComment: z.boolean().optional(),
    reply: z.boolean(),
    resolve: z.boolean(),
    verdicts: forwardCompatibleArray(PullRequestReviewVerdict),
  }),
  reviewers: z.looseObject({
    request: z.boolean(),
    listCandidates: z.boolean(),
    /** `reviewerCandidates` matches `query` past the first page. Absent means that it does not. */
    searchCandidates: z.boolean().optional(),
  }),
  edit: z
    .looseObject({
      changeRequest: z.boolean(),
      comment: z.boolean(),
      maintainerEdits: z.boolean().optional(),
    })
    .optional(),
  artifacts: z.boolean().optional(),
  stacks: z.boolean().optional(),
  stackActions: z.boolean().optional(),
  /** Stack actions also arm and cancel auto-merge for a layer and the open layers below it. */
  stackAutoMerge: z.boolean().optional(),
  labels: z.boolean().optional(),
  /** The host searches the repository's users, so that a composer can complete `@login`. */
  mentions: z.boolean().optional(),
  /** The sigils whose issue and change request references a composer can complete. */
  referenceSigils: forwardCompatibleArray(PullRequestReferenceSigil).optional(),
  /** Absent means that an empty check list says nothing. */
  checksAlwaysReport: z.boolean().optional(),
  /** The diff reads one file the paged diff withheld as too large (`pullRequests.diff` `path`). */
  withheldFileDiff: z.boolean().optional(),
});
export type PullRequestCapabilities = z.infer<typeof PullRequestCapabilities>;

/** What the viewer can do. A permission that the host does not report is granted. */
export const PullRequestViewerPermissions = z.looseObject({
  stackRebase: z.boolean().optional(),
  actions: forwardCompatibleArray(PullRequestAction),
  comment: z.boolean(),
  resolve: z.boolean(),
  verdicts: forwardCompatibleArray(PullRequestReviewVerdict),
  requestReviewers: z.boolean(),
  updateMethods: forwardCompatibleArray(PullRequestUpdateMethod).optional(),
  labels: z.boolean().optional(),
  editChangeRequest: z.boolean().optional(),
  maintainerEdits: z.boolean().optional(),
  approvalAdvisory: z.boolean().optional(),
});
export type PullRequestViewerPermissions = z.infer<typeof PullRequestViewerPermissions>;

const PullRequestMergeQueueEntry = z.looseObject({
  state: forwardCompatibleLiteral([
    "queued",
    "awaiting-checks",
    "mergeable",
    "unmergeable",
    "locked",
  ]),
  position: NonNegativeInt,
});

export const PullRequestDetail = z.looseObject({
  unresolvedThreadsBlockMerge: z.boolean().optional(),
  provider: SourceControlProviderKind,
  capabilities: PullRequestCapabilities,
  viewerPermissions: PullRequestViewerPermissions,
  projectId: ProjectId,
  projectTitle: TrimmedNonEmptyString,
  workspaceRoot: TrimmedNonEmptyString,
  repository: TrimmedNonEmptyString,
  number: PositiveInt,
  title: TrimmedNonEmptyString,
  body: z.string(),
  url: TrimmedNonEmptyString,
  author: PullRequestActor.nullable(),
  state: PullRequestState,
  isDraft: z.boolean(),
  mergeability: PullRequestMergeability,
  /** The host merges only after the branch is rebased onto its base. */
  rebaseRequired: z.boolean().optional(),
  additions: NonNegativeInt,
  deletions: NonNegativeInt,
  changedFiles: NonNegativeInt,
  headBranch: GitRefName,
  headRepositoryNameWithOwner: TrimmedNonEmptyString.nullable().optional(),
  headSha: TrimmedNonEmptyString.optional(),
  baseBranch: GitRefName,
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
  observedAt: z.number().optional(),
  mergedAt: IsoDateTime.nullable(),
  mergeCommitSha: TrimmedNonEmptyString.optional(),
  mergedBy: PullRequestActor.optional(),
  closedAt: IsoDateTime.nullable(),
  reviewers: z.array(PullRequestActor),
  labels: z.array(PullRequestLabel),
  checks: z.array(PullRequestCheck),
  mergeCapabilities: z.looseObject({
    merge: z.boolean(),
    squash: z.boolean(),
    rebase: z.boolean(),
    /** Absent from older servers; absent means not allowed. */
    "fast-forward": z.boolean().optional(),
  }),
  viewer: TrimmedNonEmptyString.optional(),
  baseComparison: forwardCompatibleLiteral(["up-to-date", "behind", "unknown"]).optional(),
  behindBy: NonNegativeInt.optional(),
  /** Absent means that the host does not report auto-merge, not that it is off. */
  autoMergeEnabled: z.boolean().optional(),
  autoMergeMethod: PullRequestMergeMethod.optional(),
  mergeQueue: PullRequestMergeQueueEntry.optional(),
  workflowApprovalsRequired: NonNegativeInt.optional(),
  reviewDecision: PullRequestReviewDecision.nullable().optional(),
  /** The latest time the host's merge queue let go of it. Absent without a merge queue. */
  mergeQueueRemoval: PullRequestMergeQueueRemoval.optional(),
  maintainerCanModify: z.boolean().optional(),
  /** Absent where the host has no private pull requests or names no visibility. */
  visibility: PullRequestVisibility.optional(),
});
export type PullRequestDetail = z.infer<typeof PullRequestDetail>;

export const PullRequestSummary = z.looseObject({
  provider: SourceControlProviderKind,
  projectId: ProjectId,
  repository: TrimmedNonEmptyString,
  number: PositiveInt,
  title: TrimmedNonEmptyString,
  url: TrimmedNonEmptyString,
  state: PullRequestState,
  isDraft: z.boolean().optional(),
  headBranch: GitRefName,
  baseBranch: GitRefName,
  closedAt: z.string().nullable().optional(),
  mergedAt: z.string().nullable().optional(),
  updatedAt: IsoDateTime,
  observedAt: z.number().optional(),
  author: PullRequestActor.nullable().optional(),
  additions: NonNegativeInt.optional(),
  deletions: NonNegativeInt.optional(),
  changedFiles: NonNegativeInt.optional(),
  reviewDecision: PullRequestReviewDecision.nullable().optional(),
  checksState: PullRequestChecksState.nullable().optional(),
  mergeability: PullRequestMergeability.optional(),
  rebaseRequired: z.boolean().optional(),
  /** `null` when the host says that it is in no stack. Absent when the read did not ask. */
  stack: PullRequestStackMembership.nullable().optional(),
  headSha: TrimmedNonEmptyString.optional(),
  /** Absent means that the read did not report auto-merge, not that it is off. */
  autoMergeEnabled: z.boolean().optional(),
  autoMergeMethod: PullRequestMergeMethod.optional(),
  mergeQueue: PullRequestMergeQueueEntry.optional(),
});
export type PullRequestSummary = z.infer<typeof PullRequestSummary>;

export const PullRequestPreview = z.looseObject({
  projectId: ProjectId,
  repository: TrimmedNonEmptyString,
  number: PositiveInt,
  title: TrimmedNonEmptyString,
  url: TrimmedNonEmptyString,
  author: PullRequestActor.nullable(),
  state: PullRequestState,
  isDraft: z.boolean(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime.optional(),
  observedAt: z.number().optional(),
});
export type PullRequestPreview = z.infer<typeof PullRequestPreview>;

export const PullRequestStack = z.looseObject({
  id: TrimmedNonEmptyString,
  number: PositiveInt,
  url: TrimmedNonEmptyString,
  base: GitRefName,
  layers: z.array(
    z.looseObject({
      number: PositiveInt,
      title: z.string().optional(),
      isDraft: z.boolean().optional(),
      headSha: TrimmedNonEmptyString.optional(),
      headBranch: GitRefName,
      state: PullRequestState,
    }),
  ),
});
export type PullRequestStack = z.infer<typeof PullRequestStack>;

export const PullRequestChecks = z.looseObject({
  observedAt: z.number().optional(),
  state: PullRequestState,
  checks: z.array(PullRequestCheck),
  /** Workflow runs that wait for a maintainer to approve them before they run. */
  workflowApprovalsRequired: NonNegativeInt.optional(),
});
export type PullRequestChecks = z.infer<typeof PullRequestChecks>;

export const PullRequestActivity = z.looseObject({
  currentApprovers: z.array(PullRequestActor).optional(),
  author: PullRequestActor.nullable().optional(),
  reviewers: z.array(PullRequestActor).optional(),
  comments: z.array(PullRequestComment),
  commentCount: NonNegativeInt,
  commentsTruncated: z.boolean(),
  reviewThreadsTruncated: z.boolean().optional(),
  reviewThreads: z.array(PullRequestReviewThread),
  /** Threads on the whole change request, apart so that `reviewThreads` keep a path. */
  overviewThreads: z.array(PullRequestOverviewThread).optional(),
  commits: z.array(PullRequestCommit),
  reactions: z.array(PullRequestReaction).optional(),
});
export type PullRequestActivity = z.infer<typeof PullRequestActivity>;

export const PullRequestThreadCommentsResult = z.looseObject({
  comments: z.array(PullRequestThreadComment),
  nextCursor: TrimmedNonEmptyString.nullable(),
  /** Comments that the host hid and this page left out. The thread's `commentCount` counts them. */
  hiddenCount: NonNegativeInt.optional(),
});
export type PullRequestThreadCommentsResult = z.infer<typeof PullRequestThreadCommentsResult>;

export const PullRequestRoutingIdentityResult = z.looseObject({
  accountId: TrimmedNonEmptyString,
  host: TrimmedNonEmptyString,
  provider: SourceControlProviderKind,
  viewer: TrimmedNonEmptyString,
});
export type PullRequestRoutingIdentityResult = z.infer<typeof PullRequestRoutingIdentityResult>;

export const PullRequestRoutingResult = z.looseObject({
  accountId: TrimmedNonEmptyString,
  host: TrimmedNonEmptyString,
  provider: SourceControlProviderKind,
  viewer: TrimmedNonEmptyString,
  projectTitle: TrimmedNonEmptyString,
  workspaceRoot: TrimmedNonEmptyString,
});
export type PullRequestRoutingResult = z.infer<typeof PullRequestRoutingResult>;

export const PullRequestLinkedThreadsResult = z.looseObject({
  threads: z.array(
    z.looseObject({
      id: ThreadId,
      projectId: ProjectId,
      title: z.string(),
      archivedAt: IsoDateTime.nullable(),
      settled: z.boolean().optional(),
    }),
  ),
});
export type PullRequestLinkedThreadsResult = z.infer<typeof PullRequestLinkedThreadsResult>;

export const PullRequestReviewerCandidateList = z.looseObject({
  candidates: z.array(
    z.looseObject({
      ...PullRequestActor.shape,
      id: TrimmedNonEmptyString,
      kind: forwardCompatibleLiteral(["user", "team"]),
      isRequested: z.boolean(),
    }),
  ),
  truncated: z.boolean(),
});
export type PullRequestReviewerCandidateList = z.infer<typeof PullRequestReviewerCandidateList>;

export const PullRequestLabelCandidateList = z.looseObject({
  candidates: z.array(
    z.looseObject({
      ...PullRequestLabel.shape,
      description: z.string().nullable(),
      isApplied: z.boolean(),
    }),
  ),
  truncated: z.boolean(),
});
export type PullRequestLabelCandidateList = z.infer<typeof PullRequestLabelCandidateList>;
