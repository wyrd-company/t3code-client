---
product: t3c
title: Source control and pull requests
order: 46
relationships:
  references: [library, api]
---

# Source control and pull requests

Clone and publish repositories, import agent sessions and work with pull requests.

## Source control repositories and clones

`sourceControl.lookupRepository` reads a repository's URLs from the forge.
`sourceControl.publishRepository` creates the repository on the forge, adds it as a
remote and pushes the current branch. With no commit to push, its `status` is
`remote_added`. `sourceControl.cloneRepository` waits for the clone.

Before showing a GitLab publication confirmation on 0.1.17, call `sourceControl.publishHost` with the checkout's `cwd` and `provider`. It requires `orchestration:read` and returns the resolved host or `null` when unavailable. Pass the confirmed host as `expectedHost` when calling `sourceControl.publishRepository` with `source-control:write`. Stock GitLab refuses the write if the host can no longer be confirmed. The guard depends on the server and forge driver.

`projectClone.start` creates the project at once and clones in the background, so a
client can show progress and cancel:

```ts
const projectId = schemas.common.ProjectId.parse(crypto.randomUUID());
await client.rpc.call("projectClone.start", {
  projectId,
  title: "Sample",
  createdAt: new Date().toISOString(),
  provider: "gitlab",
  repository: "sample/repository",
  destinationPath: "/srv/sample",
  subdirectory: "packages/sample",
});

for await (const item of client.rpc.stream("subscribeProjectClones", {})) {
  if (item.kind !== "item") continue;
  const clone = item.value.find((entry) => entry.projectId === projectId);
  if (clone && clone.phase !== "running") break;
}
```

`projectClone.start` needs `source-control:write`. On stock 0.1.16, set `subdirectory` to a slash-separated folder under the repository root. The initial reply reports the clone destination. Once cloning finishes, the project opens at the nested folder if it exists. Each stream item lists every clone that the server tracks. `projectClone.cancel` and
`projectClone.retry` answer `applied: false` when the clone is not in a phase that they
can change. A clone source is `provider` with `repository`, or `remoteUrl`. A credential
in a URL reaches Git. The server removes it from what it reports, and an error of this
library keeps `[redacted]` in place of any string that holds such a URL.

`sourceControl.signInStart` starts a forge's device flow and needs `settings:write`,
since a sign-in replaces the server's credential for that forge. `signInWait` resolves
when the sign-in ends, and `signInCancel` ends it. A server with no app for the forge
refuses with `reason: "unsupported"`. `sourceControl.appAccess` and
`sourceControl.starred` read what the server's forge account can reach.
`sourceControl.star` stars a repository as that account and needs `source-control:write`.
It answers `false` when the forge refuses, the account cannot star, or no driver serves
the provider.

`agentSessions.scan` reads the transcripts of the server's enabled providers on its host
and lists the folders that they ran in. `agentSessions.import` makes threads from the
recent transcripts of a project's folder. `expectedWorkspaceRoot` refuses the import
when the project has moved since the scan.

## Pull requests

The server reads the forge with its own credential, through one form for all of its
forge drivers. A `PullRequestRef` names a project and a pull request of that project's
repository:

```ts
const { entries, errors, nextCursors } = await client.rpc.call("pullRequests.list", {
  state: "open",
  involvement: "reviewing",
  limit: 50,
});

for (const { projectId, repository, number } of entries) {
  const ref = { projectId, repository, number };
  const detail = await client.rpc.call("pullRequests.detail", ref);
  const { patch } = await client.routes.call("pullRequests.diff", { body: ref });
}
```

`errors` lists each project that could not be read, and the other rows still arrive.
Pass `nextCursors` back as `cursors` for the next page. A row has zero line counts until
`pullRequests.listStats` reads them. `pullRequests.detail` has `capabilities`, which say
what the host can do, and `viewerPermissions`, which say what the viewer can do.
Read a pull-request list row's `viewer` before falling back to `viewers[host]`. A host can use different accounts for different owners. Detail may report the host's `reviewDecision` and whether the viewer's approval is advisory. Thread links can identify a `reviewTarget`, and watches can carry `pushedAt` while the host catches up or `stoppedAt` after Stop clears a watch. Linked issue keys compare case-insensitively.

`pullRequests.routingIdentity` takes a host and, on 0.1.17, an optional `repository` in `owner/name` form. This resolves the account GitHub uses for that owner. Omitting it asks for the host's general account. For an older server, use its answer only when the general account is the one you want.

Page the diff route with `cursor`. Stock 0.1.16 can include `mergeQueue` on pull-request summaries and details. Its state and position distinguish a queued GitHub pull request from ordinary auto-merge.

`pullRequests.summary`, `preview`, `checks`, `activity`, `stack`, `filesViewed` and
`changeBreakdown` read one part of a pull request. `threadComments` reads the next
comments of a review thread from its `nextCommentsCursor`, and `diffFileContents` reads
the two sides of one file. `reviewGuide` reads the stored guide and generates nothing.
`linkedThreads` lists the threads linked to a pull request, with `settled` for each.
`filterOptions`, `reviewerCandidates` and `labelCandidates` list the values that a client
can offer. `filterOptions` with kind `references` and a `sigil` (`#` or `!`) lists the
issues and change requests that a comment can reference, in `references`. The sigils are in
`capabilities.referenceSigils`, and `capabilities.mentions` says if the host completes
`@login`. `reviewerCandidates` takes a `query` that the host matches past the first page
when `capabilities.reviewers.searchCandidates` is on.
`pullRequests.subscribeRefreshes` with an empty input sends a numeric revision after which a client reads again.
`pullRequests.invalidate` drops cached reads, so that the next read asks the host: those
of one pull request with `reference`, listings and viewers without it, and only viewed
marks with `filesViewedOnly`. Then it tells subscribers, except with `filesViewedOnly`.

With `capabilities.artifacts` on stock 0.1.17, `pullRequests.artifacts` reads a page of GitHub pull request reports. It requires `orchestration:read`. Start with `page: 1` and continue while `hasNextPage` is true. Pass `headSha` to select reports for that commit. When a report has `htmlUpdatedAt`, reuse the page request, including `headSha` if supplied, and add `html: { number: report.number, updatedAt: report.htmlUpdatedAt }`. The HTML response has an empty `items` list and omits `html` if that revision is no longer available.

```ts
const pageRequest = { ...ref, page: 1 };
const result = await client.rpc.call("pullRequests.artifacts", pageRequest);
const report = result.items.find((item) => item.htmlUpdatedAt !== undefined);
if (report?.htmlUpdatedAt !== undefined) {
  const { html } = await client.rpc.call("pullRequests.artifacts", {
    ...pageRequest,
    html: { number: report.number, updatedAt: report.htmlUpdatedAt },
  });
}
```

A write takes a `PullRequestRef` and goes to the host with the server's credential. It
needs `source-control:write`:

```ts
await client.rpc.call("pullRequests.comment", { ...ref, body: "Sample comment" });
await client.rpc.call("pullRequests.submitReview", {
  ...ref,
  verdict: "approve",
  body: "Sample review",
  comments: [
    { path: "sample.txt", position: { kind: "added", newLine: 1 }, body: "Sample line comment" },
  ],
});
await client.rpc.call("pullRequests.runAction", { ...ref, action: "merge", mergeMethod: "squash" });
```

A write answers with nothing, except `pullRequests.runAction` with `replyWithSummary: true`.
It answers with the pull request's summary when the host's reply has one, and `undefined`
when it does not.

`update`, `updateComment`, `replyToThread`, `setThreadResolution`, `setReaction`,
`requestReviewers`, `setLabels` and `setFilesViewed` change one part of a pull request.
Read `capabilities` and `viewerPermissions` from `pullRequests.detail` first. A host with
no pending review can post part of a review and then fail, and it sends the verdict last.
`capabilities.viewedFiles` says if viewed marks are on the host or on this server.

`pullRequests.generateReviewGuide` needs `orchestration:operate` and the
`reviewGuidesEnabled` setting, and the project must be a checkout of the repository. It
starts a run with the review guide model and answers at once. `pullRequests.reviewGuide`
reads the run and then the guide. `pullRequests.reportState` tells the server the state
that a client read.

A driver can lack a part: GitLab has no routing identity, stacks, paged thread comments,
label writes or `request-changes` verdict. A failure is a `PullRequestUnavailableError`, whose `reason` says that the tool
or credential is missing or the host is not supported, or a `PullRequestOperationError`.
Starting with T3 Code 0.1.13, the diff route returns HTTP 503 for both errors.
On 0.1.12, it returns HTTP 502 for `PullRequestOperationError`.
`expectedAccountId`, with `host`, refuses a read unless the server's credential
for the host is that account.

`pullRequests.subscribeRefreshes` yields numeric revisions by default. With `{ scoped: true }`, supporting servers also report a stream ID and can identify the affected projects, repositories or PR reference. If a scope is missing, refresh every view watching the stream. Use the stream ID to detect a restart. For Git review, request `includeFileFingerprints` to cache file patches. Use the same preview options on both reads, including `metadataOnly: true` for append-only completion. With a completion token and `completionDelta: true`, `review.getDiffPreview` can return `completionMode: "unchanged"` or `"append-files"`. Reuse the earlier tracked preview in either case and append any supplied files.

On 0.1.14, `pullRequests.listStats` includes `host` when the server knows it. Include that host when joining stats to pull requests in a project with same-named repositories on several forges. `git.runStackedAction` accepts `expectedBranch` to refuse an action after the checkout moves. A failed action can report `createdBranch` if it created a branch before failing.
