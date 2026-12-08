import { z } from "zod";
import {
  NonNegativeInt,
  ProjectId,
  TrimmedNonEmptyString,
  forwardCompatibleLiteral,
} from "./common.ts";
import { PullRequestRef } from "./pullRequestInputs.ts";

export const PullRequestRefreshScope = z.looseObject({
  projectId: ProjectId.optional(),
  projectIds: z.array(ProjectId).optional(),
  repositories: z
    .array(
      z.looseObject({
        host: TrimmedNonEmptyString,
        repository: TrimmedNonEmptyString,
      }),
    )
    .optional(),
  reference: PullRequestRef.optional(),
});
export type PullRequestRefreshScope = z.infer<typeof PullRequestRefreshScope>;

export const PullRequestRefreshEvent = z.looseObject({
  revision: NonNegativeInt,
  /** Changes when the server recreates its pull request service. */
  streamId: TrimmedNonEmptyString.optional(),
  scope: PullRequestRefreshScope.optional(),
  reason: forwardCompatibleLiteral([
    "turn",
    "turn-pushed",
    "mutation",
    "checks-rerun",
    "invalidate",
  ]).optional(),
});
export type PullRequestRefreshEvent = z.infer<typeof PullRequestRefreshEvent>;

export const PullRequestRefreshSignal = z.union([NonNegativeInt, PullRequestRefreshEvent]);
export type PullRequestRefreshSignal = z.infer<typeof PullRequestRefreshSignal>;

export const PullRequestSubscribeRefreshesInput = z.looseObject({
  /** Opt in to a revision with stream identity and the affected scope, when available. */
  scoped: z.boolean().optional(),
});
export type PullRequestSubscribeRefreshesInput = z.infer<typeof PullRequestSubscribeRefreshesInput>;
