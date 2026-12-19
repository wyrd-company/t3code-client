// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import { NonNegativeInt } from "../../schemas/common.ts";
import {
  PullRequestActionInput,
  PullRequestActivity,
  PullRequestArtifacts,
  PullRequestArtifactsInput,
  PullRequestChangeBreakdown,
  PullRequestChecks,
  PullRequestCommentInput,
  PullRequestCommentUpdateInput,
  PullRequestDetail,
  PullRequestDiffFileContentsInput,
  PullRequestDiffFileContentsResult,
  PullRequestFilesViewedResult,
  PullRequestFilterOptions,
  PullRequestFilterOptionsInput,
  PullRequestInvalidateInput,
  PullRequestLabelCandidateList,
  PullRequestLabelChangeInput,
  PullRequestLinkedThreadsResult,
  PullRequestListInput,
  PullRequestListResult,
  PullRequestListStatsInput,
  PullRequestListStatsResult,
  PullRequestPreview,
  PullRequestReactionInput,
  PullRequestRef,
  PullRequestRefreshSignal,
  PullRequestSubscribeRefreshesInput,
  PullRequestReportStateInput,
  PullRequestReviewerCandidateList,
  PullRequestReviewerCandidatesInput,
  PullRequestReviewerRequestInput,
  PullRequestReviewGuideResult,
  PullRequestRoutingIdentityInput,
  PullRequestRoutingIdentityResult,
  PullRequestRoutingResult,
  PullRequestSetFilesViewedInput,
  PullRequestStack,
  PullRequestSubmitReviewInput,
  PullRequestSummary,
  PullRequestThreadCommentsInput,
  PullRequestThreadCommentsResult,
  PullRequestThreadReplyInput,
  PullRequestThreadResolutionInput,
  PullRequestUpdateInput,
} from "../../schemas/pullRequests.ts";
import { VoidSuccess, defineMethod, defineOptInMethod } from "../spec.ts";

/** A write that the server sends to the host with its own credential. */
const hostWrite = <Payload extends z.ZodType>(payload: Payload) =>
  defineMethod({
    payload,
    success: VoidSuccess,
    stream: false,
    scope: "source-control:write",
  });

export const pullRequestsMethods = {
  /** Rows arrive with zero line counts. `pullRequests.listStats` reads them. */
  "pullRequests.list": defineMethod({
    payload: PullRequestListInput,
    success: PullRequestListResult,
    stream: false,
    scope: "orchestration:read",
  }),
  "pullRequests.listStats": defineMethod({
    payload: PullRequestListStatsInput,
    success: PullRequestListStatsResult,
    stream: false,
    scope: "orchestration:read",
  }),
  "pullRequests.filterOptions": defineMethod({
    payload: PullRequestFilterOptionsInput,
    success: PullRequestFilterOptions,
    stream: false,
    scope: "orchestration:read",
  }),
  "pullRequests.summary": defineMethod({
    payload: PullRequestRef,
    success: PullRequestSummary,
    stream: false,
    scope: "orchestration:read",
  }),
  "pullRequests.routing": defineMethod({
    payload: PullRequestRef,
    success: PullRequestRoutingResult,
    stream: false,
    scope: "orchestration:read",
  }),
  /** Resolves the host account or the account for a repository owner. Requires `orchestration:read`. */
  "pullRequests.routingIdentity": defineMethod({
    payload: PullRequestRoutingIdentityInput,
    success: PullRequestRoutingIdentityResult,
    stream: false,
    scope: "orchestration:read",
  }),
  /** Reads one page of GitHub PR artifacts or the HTML for a specific revision. Requires `orchestration:read`. */
  "pullRequests.artifacts": defineMethod({
    payload: PullRequestArtifactsInput,
    success: PullRequestArtifacts,
    stream: false,
    scope: "orchestration:read",
  }),
  /** `null` when the pull request is in no stack. */
  "pullRequests.stack": defineMethod({
    payload: PullRequestRef,
    success: PullRequestStack.nullable(),
    stream: false,
    scope: "orchestration:read",
  }),
  "pullRequests.linkedThreads": defineMethod({
    payload: PullRequestRef,
    success: PullRequestLinkedThreadsResult,
    stream: false,
    scope: "orchestration:read",
  }),
  "pullRequests.detail": defineMethod({
    payload: PullRequestRef,
    success: PullRequestDetail,
    stream: false,
    scope: "orchestration:read",
  }),
  "pullRequests.preview": defineMethod({
    payload: PullRequestRef,
    success: PullRequestPreview,
    stream: false,
    scope: "orchestration:read",
  }),
  "pullRequests.checks": defineMethod({
    payload: PullRequestRef,
    success: PullRequestChecks.nullable(),
    stream: false,
    scope: "orchestration:read",
  }),
  "pullRequests.activity": defineMethod({
    payload: PullRequestRef,
    success: PullRequestActivity,
    stream: false,
    scope: "orchestration:read",
  }),
  /** Reads the stored guide. It starts no generation. */
  "pullRequests.reviewGuide": defineMethod({
    payload: PullRequestRef,
    success: PullRequestReviewGuideResult,
    stream: false,
    scope: "orchestration:read",
  }),
  /** The next comments of a review thread from its `nextCommentsCursor`. */
  "pullRequests.threadComments": defineMethod({
    payload: PullRequestThreadCommentsInput,
    success: PullRequestThreadCommentsResult,
    stream: false,
    scope: "orchestration:read",
  }),
  "pullRequests.diffFileContents": defineMethod({
    payload: PullRequestDiffFileContentsInput,
    success: PullRequestDiffFileContentsResult,
    stream: false,
    scope: "orchestration:read",
  }),
  "pullRequests.filesViewed": defineMethod({
    payload: PullRequestRef,
    success: PullRequestFilesViewedResult,
    stream: false,
    scope: "orchestration:read",
  }),
  "pullRequests.changeBreakdown": defineMethod({
    payload: PullRequestRef,
    success: PullRequestChangeBreakdown,
    stream: false,
    scope: "orchestration:read",
  }),
  /** `query` needs `capabilities.reviewers.searchCandidates`. */
  "pullRequests.reviewerCandidates": defineMethod({
    payload: PullRequestReviewerCandidatesInput,
    success: PullRequestReviewerCandidateList,
    stream: false,
    scope: "orchestration:read",
  }),
  "pullRequests.labelCandidates": defineMethod({
    payload: PullRequestRef,
    success: PullRequestLabelCandidateList,
    stream: false,
    scope: "orchestration:read",
  }),
  /** Each item is a new refresh revision, after which a caller reads again. No item until the first. */
  "pullRequests.subscribeRefreshes": defineOptInMethod({
    payload: PullRequestSubscribeRefreshesInput,
    success: PullRequestRefreshSignal,
    defaultReply: { flag: "scoped", schema: NonNegativeInt },
    stream: true,
    scope: "orchestration:read",
  }),
  /**
   * A refresh revision each time the threads linked to pull requests change, apart from
   * `pullRequests.subscribeRefreshes` so that it does not refetch forge reads. Needs a server
   * that advertises `linkedThreadRefreshes`; older servers need polling.
   */
  "pullRequests.subscribeLinkedThreadRefreshes": defineMethod({
    payload: z.looseObject({}),
    success: NonNegativeInt,
    stream: true,
    scope: "orchestration:read",
  }),
  /**
   * Starts a run with the review guide model, if none runs for this head, and answers
   * at once. `pullRequests.reviewGuide` reads the run and then the guide. Needs
   * `reviewGuidesEnabled`, and a project that is a checkout of the repository.
   */
  "pullRequests.generateReviewGuide": defineMethod({
    payload: PullRequestRef,
    success: PullRequestReviewGuideResult,
    stream: false,
    scope: "orchestration:operate",
  }),
  /**
   * Drops the cached reads that the input names, and tells subscribers to read again.
   * With `filesViewedOnly`, no subscriber is told, so the caller reads again itself.
   */
  "pullRequests.invalidate": defineMethod({
    payload: PullRequestInvalidateInput,
    success: VoidSuccess,
    stream: false,
    scope: "orchestration:read",
  }),
  /** Tells the server the state that a client read, so that it can sync a linked thread. */
  "pullRequests.reportState": defineMethod({
    payload: PullRequestReportStateInput,
    success: VoidSuccess,
    stream: false,
    scope: "orchestration:read",
  }),
  /** Marks are on the host or on this server, as `capabilities.viewedFiles` says. */
  "pullRequests.setFilesViewed": hostWrite(PullRequestSetFilesViewedInput),
  /** The summary after the action with `replyWithSummary`, else undefined. */
  "pullRequests.runAction": defineMethod({
    payload: PullRequestActionInput,
    success: z
      .null()
      .or(z.undefined())
      .transform(() => undefined)
      .or(PullRequestSummary),
    stream: false,
    scope: "source-control:write",
  }),
  "pullRequests.update": hostWrite(PullRequestUpdateInput),
  "pullRequests.comment": hostWrite(PullRequestCommentInput),
  "pullRequests.updateComment": hostWrite(PullRequestCommentUpdateInput),
  /** A host with no pending review can post part of a review and then fail. The verdict is last. */
  "pullRequests.submitReview": hostWrite(PullRequestSubmitReviewInput),
  "pullRequests.replyToThread": hostWrite(PullRequestThreadReplyInput),
  "pullRequests.setThreadResolution": hostWrite(PullRequestThreadResolutionInput),
  "pullRequests.setReaction": hostWrite(PullRequestReactionInput),
  "pullRequests.requestReviewers": hostWrite(PullRequestReviewerRequestInput),
  "pullRequests.setLabels": hostWrite(PullRequestLabelChangeInput),
};
