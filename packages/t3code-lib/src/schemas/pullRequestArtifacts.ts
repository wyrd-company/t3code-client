import { z } from "zod";
import { PositiveInt, TrimmedNonEmptyString } from "./common.ts";
import { PullRequestRef } from "./pullRequestInputs.ts";

export const PullRequestArtifactsInput = PullRequestRef.extend({
  page: PositiveInt,
  headSha: TrimmedNonEmptyString.optional(),
  /** Requests the HTML for this artifact and revision on the given page. */
  html: z.looseObject({ number: PositiveInt, updatedAt: z.string() }).optional(),
});
export type PullRequestArtifactsInput = z.infer<typeof PullRequestArtifactsInput>;

export const PullRequestArtifacts = z.looseObject({
  items: z.array(
    z.looseObject({
      number: PositiveInt,
      name: z.string(),
      author: z.string().nullable(),
      commitSha: z.string().nullable(),
      markdown: z.string().nullable(),
      htmlUpdatedAt: z.string().optional(),
    }),
  ),
  hasNextPage: z.boolean(),
  /** Present when the requested HTML artifact is found at the supplied revision. */
  html: z.string().optional(),
});
export type PullRequestArtifacts = z.infer<typeof PullRequestArtifacts>;
