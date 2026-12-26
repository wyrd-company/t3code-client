---
product: t3c
title: Working with threads
order: 41
relationships:
  references: [library, api]
---

# Working with threads

Read, watch and control threads.

## Reading threads

`client.threads.findByNativeSession(providerInstanceId, nativeSessionId)` returns
the matching T3 Code thread id or `null`. It searches active and archived threads,
including earlier sessions after provider switches. Provider means an exact
instance id; session means `nativeThreadRef.nativeId`. Multiple matching threads
raise `T3PreconditionError`, and read failures propagate.

Thread inspection reads the full HTTP detail. `threads.status(id)` returns the
thread record, active and latest runs, queued runs with `queueHeld`, pending
approval/question counts and the shell's background work (`null` when the shell
does not list the thread). `threads.usage(id)` returns provider-thread context
usage and provider-turn usage with their owning ids; absent usage stays absent.
`threads.diff(id, range?)` diffs the whole thread through the latest completed
checkpoint, or the exact `{ fromTurnCount, toTurnCount }` range.
`orchestration.getThreadTitles` takes `threadIds` and returns the titles of the
threads that exist, archived ones included, keyed by id. Unknown and deleted ids
are absent. On a server that advertises `threadLinkMetadata`,
`orchestration.getThreadLinkMetadata` returns `{ title, projectId }` the same way.
`orchestration.subscribePromptSuggestion` streams the predicted next prompt of a
thread, `{ runId, text }` or `null` when there is none.

```ts
const titles = await client.rpc.call("orchestration.getThreadTitles", { threadIds: [threadId] });
```

`threads.search({ query, limit? })` returns at most `limit` (default and maximum 50) threads, one match each, and reports the limit. `threads.searchContent(input)`
is the server's within-thread find and requires `orchestration:read`. When resuming from a saved hit, pass `start: { entryId, occurrence, near: { before, after } }`. Use up to 256 characters of surrounding text on each side. Stock 0.1.16 prefers the closest text match in that entry when occurrence indices shift. Older servers use the saved `occurrence`.

To read only selected records, call `orchestration.getThreadProjection` with `fields`. The thread record still comes back, with empty arrays for unrequested records. Use `subagentId` to narrow the `subagents` slice and `omitCheckpointFiles` when checkpoint IDs and ordinals are sufficient. For within-thread find, pass `providerInstanceId` to choose which provider's catalog supplies skill labels. Explicit `skills` take precedence.

With `threadFind` on stock 0.1.18, pass `noneSelectedLabel` to search for the translated label on answered cards with no selection. The default is “None selected”. The option also works with `orchestration.searchThreadStream` and requires `orchestration:read`.

## Watching threads

`T3Client.create` accepts optional connection timing: `backoff` (the exported
`BackoffPolicy`: `initialMs`, `factor`, `maxMs`, optional `jitter`),
`pingIntervalMs`, `missedPongLimit`, and `openTimeoutMs`. Defaults remain a
500 ms × 1.5 reconnect backoff capped at 5 s with jitter 0.2, a ping every
5 s, and a drop after 3 unanswered pongs at the next interval. There is no
open timeout unless supplied. `openTimeoutMs` bounds the WebSocket handshake
after URL and header resolution; expiry abandons that socket and retries with
backoff.

`client.shell.snapshot()` reads the shell: projects, active threads, and
archived threads. `client.threads.detail(threadId)` reads a thread's full
projection over HTTP and `client.threads.projection(threadId)` a bounded one
over RPC.

A shell row can set `latestRunQuiet` when a scheduled run completes without a reply. A provider-native child with `status: "idle"` and `parked: true` is still waiting to be woken. File-change items can report `operation` and command items can report `description`. For old file-change data, the inline diff and count fields are still readable when present. An assistant message can report image dimensions in `mediaSizes`, keyed by the normalized Markdown destination.

Thread and shell watches wait through transient connection failures, including
an unavailable server at startup and repeated empty subscriptions. They resume
from the last cursor and filter replay overlap. Credential rejection ends the
watch with an error; abort ends it quietly, and closing the client ends it with
a connection error.

`client.threads.watch(threadId)` yields the server's stream items
(`snapshot`, `synchronized`, `event`) plus derived items: `assistant-delta`
(the assistant text so far and what the last update appended),
`approval-requested`, `user-input-requested`, `request-resolved`,
`turn-settled`, `decode-error`, and `reconnected` after the socket was lost
and the subscription resumed from the last sequence.

To resume from a stored cursor, pass `afterSequence` with its `eventLogId`. For a thread, get the ID from the socket's `synchronized` marker or a bounded HTTP thread snapshot. For the shell, get it from a snapshot or a `synchronized` marker. Keep the previous ID when a marker omits it. When the server sends a replacement snapshot, replace cached rows and use its sequence even if it is lower. If `shell.watch` with `httpSnapshotFallback` yields `snapshot-required`, read a new shell snapshot and resume with its sequence and ID.

On stock 0.1.18, thread detail can name `launchedFrom`, and messages and notifications can identify the originating thread. Command notifications can report `commandCount`, including when the server uses the legacy `background_command` spelling. Expanded command output can include `savedOutputPath`. A tool item with `outputExpired: true` has lost its saved result, so skip fetching the result again.

`startTurn` takes `delivery`: `auto` (default) lets the server steer or queue
the message when a run is active, `steer` and `restart` target the active
run, `queue` waits behind it, and `start` insists on a new run. `freshContext:
true` starts a new provider session without the thread's earlier context. The
earlier runs stay visible, and the message never steers. The run and its user
message report `freshContext`.

An explicit `queue` request sets `run.explicitQueue`. The server can steer a
later automatic agent message into the active run while that queue entry waits.
Mention paths and review comment paths keep their leading and trailing spaces.

When you dispatch `runtime-request.respond` directly with `orchestration:operate`, stock WebSocket access stamps `createdBy: "user"`. It takes the supplied `creationSource` or defaults it to `web`. For live questions, a recorded answer with text carries that attribution. An ordinary approval decision resolves the request.

On stock 0.1.18, send an optional `answeredBy` thread reference with a user-input answer to record where it came from. Use `stoppedBy` on a direct `run.interrupt` or `thread.stop` to record the initiating thread on a stop item. These commands require `orchestration:operate`, and `thread.stop` also needs a server that advertises `threadStop`. A reference can include the environment ID and title alongside the thread ID.

When a push needs approval to run repository hooks, an `approval-requested`
event can carry `item.pushHooks` with the branch, hook files and configured
commands. Show those details with the approval prompt.

Pass a JSON Schema object as `outputSchema` to ask a new run for structured
data. A message with `outputSchema` cannot steer an active run. If the agent
submits a value the server accepts, read it from `run.output.value`.

```ts
const turn = await client.threads.startTurn({
  threadId,
  text: "Summarize the changes in one sentence.",
  outputSchema: {
    type: "object",
    properties: { summary: { type: "string" } },
    required: ["summary"],
  },
});
const { run } = await turn.completion;
console.log(run.output?.value);
```

A `thread.settle` command can carry `expectedLatestRunId`. The server then
refuses the settle with `OrchestrationV2DispatchCommandError` when the thread's
latest run is a different one.

For a compact thread stream, the typed `orchestration.subscribeThread` accepts `acceptDeferredWork`, `acceptDeferredTurns`, `acceptTextDeltas`, `acceptCompactItemBodies` and `acceptPrunedOffWindowMessages`. When a row carries `deferredWork`, expand it with `orchestration.threadHistoryPage` using its cursor and `view: "work"`. A deferred-turn page may supply `deferredTurn: true` and its own `messages`. Apply a `text-delta` at its UTF-16 offset to the indicated message, turn item or proposed plan. Use `orchestration.getTurnItem` to fetch full preview-only bodies marked with `textOmitted`, `filesOmitted`, `promptOmitted` or `resultOmitted`. The library resolves compact ID tables before returning records. Use `boundedSnapshotProjection` to restore local visible turn items when the snapshot says `turnItemsOmitLocalVisible`.

On stock 0.1.17, a bounded snapshot can keep the newest turn's prompt and latest rows while leaving a gap between them. Opt in with `acceptBoundedSnapshot: true` and `acceptHistoryGap: true` on `orchestration.subscribeThread`, or `historyGap: "1"` on either bounded HTTP read. Page the gap with `historyGapCursor` and the rows before the prompt with `historyCursor`. Both reads and subscriptions require `orchestration:read`.

```ts
const snapshot = await client.routes.call("orchestration.threadBoundedSnapshot", {
  params: { threadId },
  query: { historyGap: "1" },
});
if (snapshot.historyGapCursor !== undefined) {
  const page = await client.threads.historyPage(threadId, snapshot.historyGapCursor);
  console.log(page.items);
}
```

Pass `throughStart: "1"` on `threads.historyPage` or the typed history route to target the first entry in the selected view. The HTTP route also takes `detach: "1"` to get the page around a distant target, marked `detached`. In `view: "work"` the server ignores `throughStart`. Omit these options for ordinary pagination.

## Move a thread's workspace

Use `threads.moveWorkspace` on an idle thread to change its project or working directory on the same server. The server detaches the old provider session and moves the thread's scheduled tasks to the destination project. The call requires `orchestration:operate`. Check `environment.capabilities.threadWorkspaceMoves` before offering the action.

```ts
import { projectId } from "@wyrd-company/t3code-lib";

const target = { type: "project", projectId: projectId("sample-project") } as const;
const moved = await client.rpc.call("threads.moveWorkspace", { threadId, target });
console.log(moved.projectId, moved.cwd);
```

Use `{ type: "scratch" }` to move into Scratch, which can create a project and folder on the server. Use `{ type: "directory", path }` with an absolute path on the server to change the working directory within the current project. Use `{ type: "project-directory", path }` to repair a missing project root for its threads. Stock 0.1.14 includes archived checkout owners in `client.shell.worktreeThreadIds(path)`. Stock 0.1.16 also includes threads whose worktree path is inside the requested folder, including a path reached through a symlink.

A pending background task with `needsUserAction: true` is waiting for someone to act outside the thread.

To continue on a linked server, use [thread handoff](guide-remote-access.md#move-a-thread-to-a-linked-environment).

## Launch a worktree

`threads.launch` requires `orchestration:operate`. A worktree launch can create branches and checkouts and run the project's approved setup. An initial message also starts agent work. With `worktreeLaunchWithoutBaseRef` on stock 0.1.17, you can omit `baseRef` when launching from a plain project folder. It opens the project folder when there are no repositories to prepare. For selected nested repositories, `plainProjectBaseRef` supplies the starting ref and defaults to `HEAD`. A project rooted in Git requires a base ref for a new launch. Set `discoveredOptional: true` to treat selected discovered repositories as optional during preparation.

Subscribe with `client.rpc.stream("subscribeWorktreeSetup", { threadId, includeProjectCheck: true })` and `orchestration:read` to include the `check-project` stage when the server resolves a worktree base. The schedule and deferred-message workspace inputs still require `baseRef` for new worktrees.

For a workspace change through `threads.update`, pass `continuation: { messageId, resumeRunId }` to let stock interrupt and resume the named active run. It refuses the workspace change if another run has taken over. On stock 0.1.18, send a new message after the update completes. The update requires `orchestration:operate`.

## Group threads

Check `environment.capabilities.threadGroups` before offering thread groups. Enable `threadGroupsEnabled` in Settings → Labs or through `server.updateSettings` with `settings:write`. With groups enabled, pass `group: { id, name }` on `threads.create` or `threads.launch` to group a new thread. With groups off, create and launch ignore `group`. A launch that reuses an existing thread keeps its current group. All three thread writes require `orchestration:operate`.

Use `threads.setGroup` to join or leave a group. Specify `expectedGroup` to reject the edit if membership has changed, or use `null` to require that the thread have no group. The server refuses the edit with groups off. Joining an asleep group can snooze an eligible thread until its latest member wakes. Stock 0.1.17 represents an open-ended snooze as `snoozedUntil: "9999-12-31T23:59:59.000Z"` on thread reads. Show it as snoozed until manually woken.

```ts
const group = {
  id: "sample-team",
  name: "Sample team",
  icon: { kind: "monogram", text: "S", color: "blue" },
} as const;
await client.threads.setGroup(threadId, group, { expectedGroup: null });
console.log((await client.threads.projection(threadId)).thread.group);
```

Group writes accept an optional emoji, Lucide icon or monogram in `icon`. Thread reads and shell rows decode an unrecognized icon as `null`. The create, launch and set-group methods omit that value on the wire, including in `expectedGroup`. When dispatching directly, omit a null icon yourself. Stock checks the expected group's ID and name. Group changes emit `thread.tags-updated`. A shell patch with `group: null` clears the group.

## Stop and queue controls

Native thread controls are available through `client.threads`:

- `stopThread(threadId, options?: {reason?: string}, signal?)` sends native Stop
  without an active-run lookup. It works for idle, queued and background work.
  Any reason string, including empty or padded text, passes unchanged.
- `resumeQueue(threadId, signal?)` resumes held queued messages.
- `startQueuedRun(threadId, runId, signal?)` selects a queued plain user message
  on a stopped thread. Select `runId` from `status(threadId).queuedRuns` or
  stock MCP's `queuedRunId`.

Resume and selected Start clear the hold on **all** queued runs. Selected Start
chooses that message first; other queued messages may follow. Each method
resolves on command acknowledgement, forwards cancellation and propagates
server dispatch errors. No capability or version gate or fallback is applied.
The legacy `stop(threadId, signal?)` keeps its active-run interruption with
`holdQueue`, including a no-op when idle.

Stock 0.1.17 accepts `unattended: true` on `queued-message.promote-to-steer` through `threads.dispatch` with `orchestration:operate`. It promotes a queued message only when the current turn can take it as a steer. For a message-mode question, `threads.respondToUserInput` uses an optional `modelSelection` if the answer starts a run on an idle thread. Answering requires `orchestration:operate`.

## Rewind to a checkpoint

On stock T3 Code 0.1.15, inspect the checkpoint before sending `checkpoint.rollback`. If it has `conversationOnly: true`, pass `restoreFiles: false` to rewind the conversation while keeping the workspace files. The server also requires that the provider handoff at that boundary was delivered inline. Stock 0.1.14 omits `conversationOnly` and treats these runless checkpoints as a rewind to the start of the thread.

If either condition fails at dispatch, the library throws `T3RpcError` with an `OrchestrationV2DispatchCommandError` record. Read `error.record.detail` after narrowing the error to that tag. It tells you to keep file changes when the preceding run has no file checkpoint, or says that the provider conversation cannot be restored to the start of the handoff. The refusal occurs before any rollback metadata changes on the thread. Check both conditions before retrying.

After accepting a rollback, the server rechecks the target during execution. If either condition fails at that point, the server records its generic rollback failure message in `thread.rollbackFailure.message`.

## Typed turn items and errors

Turn items are typed by `type`. An item of a type this client does not
recognise arrives with `unknown: true` and its raw record; arrays in a
projection drop such items, as the T3 clients do:

```ts
for (const item of detail.projection.turnItems) {
  if (isTurnItemOfType(item, "command_execution")) {
    console.log(item.input, item.exitCode);
  }
}
```

`T3RpcError.record` is the server's error, typed by its `_tag`;
`error.is("OrchestrationV2DispatchCommandError")` narrows it.

When a `feedback_request` turn item is pending, show its `preview` to the user.
Call `agentFeedback.answerRequest` with `{ threadId, turnItemId, answer }`,
where `answer` is `"send"` or `"decline"`. Send `includeConversation: true`
only if the user wants to include the card's conversation trace. The call
needs `orchestration:operate`. Read these cards from thread turn items.

## Scheduled tasks

Starting with T3 Code 0.1.12, you can clear a scheduled task's thread binding. Send
`unbindThread: true` with no `threadId` to `client.scheduledTasks.upsert`
along with the task's configuration. The next run starts a thread.
An omitted or null `threadId` alone can preserve the thread bound by a first
run when the task retains a one-thread mode.

Check `environment.capabilities.scheduledTaskGateScripts` before relying on a gate. Older servers ignore `gateScript` and omit it from the returned task. Timed runs on those servers proceed without the gate.

When reading a scheduled task, use `sendMode ?? "queue"` for the stored mode, including on older servers. Stock 0.1.17 uses that mode only when continuing a thread. New-thread and fresh-session runs queue. If `lastRunStatus` is `succeeded`, also check `lastRunQueued` and `lastRunInProgress` before showing the turn as complete.

When the server advertises `scheduledTaskSendMode`, set `sendMode: "auto"` in an upsert or update to let future deliveries steer an eligible active run in the continuing thread. Set `"queue"` to queue instead, or omit the field to keep the stored mode. This requires `orchestration:operate` and the update method also reads the task with `orchestration:read`.

When creating a task on stock 0.1.18, use `client.scheduledTasks.upsert` with `createdFrom: { threadId }` to record its originating thread. This requires `orchestration:operate`. Stock keeps the original attribution on every later save. The separate `threadId` on the upsert sets the delivery target.

When writing a webhook filter on stock 0.1.18, use nonempty path segments such as `body.action` or `headers.x-event`. A stored filter with an empty or trailing segment can still be read. Correct its path before sending it in a new filter list.

Use `gateScript` with `client.scheduledTasks.upsert` or `update` to run a shell command on the server in the target thread's working directory or the task's project context before a timed run. The server uses `/bin/sh -c` or Windows `cmd.exe /d /s /c` and gives the command 60 seconds. Exit zero lets the timed run proceed. A nonzero exit skips the occurrence. If the command cannot start or times out, the server skips the occurrence and records the cause in `lastRunError`. Run Now and webhook deliveries bypass the timed gate.

Omit `gateScript` to keep the stored command or pass `null` to clear it. Changes require `orchestration:operate`. Read the stored command through `client.scheduledTasks.get` with `orchestration:read`.

```ts
const { capabilities } = await client.server.environment();
if (capabilities.scheduledTaskGateScripts) {
  await client.scheduledTasks.update(taskId, { gateScript: "git diff --quiet" });
  const task = await client.scheduledTasks.get(taskId);
  console.log(task?.gateScript);
}
```

## Durable workflows

Enable the server's `workflowsEnabled` setting to use durable workflows.
A workflow can run steps, wait for a person's answer and resume later.
Use its [webhook](guide-remote-access.md#guests-and-webhooks) to start a
webhook-triggered workflow, then use the returned `runId` to follow it.

`workflows.subscribe` streams recent runs and open questions. Request
`changes: true` to receive changes after the initial snapshot and apply each
item with `schemas.workflow.applyWorkflowRunsUpdate`.

```ts
import { schemas } from "@wyrd-company/t3code-lib";

let snapshot: schemas.workflow.WorkflowRunsSnapshot | undefined;
for await (const item of client.rpc.stream("workflows.subscribe", { changes: true })) {
  if (item.kind === "decode-error") throw item.error;
  snapshot = schemas.workflow.applyWorkflowRunsUpdate(snapshot, item.value);
  console.log(snapshot.runs.find((run) => run.runId === runId)?.status);
}
```

Call `workflows.get` with `{ runId }` to read the result, steps and
references. Use the `workflows.counts` stream for `needsYou`, `active`
and `total` counts. Both calls and the subscription need
`orchestration:read`.

`workflows.about` finds up to 500 runs for a subject, newest first, with
their open questions. Pass a web address or thread ID as `subject`. For an
issue or pull request, you can also pass its `issue` or `pullRequest`
reference so that different URLs for the same item can match.

```ts
const { runs, questions } = await client.rpc.call("workflows.about", {
  subject: "https://example.test/work/1",
});
console.log(runs[0]?.subject?.title, questions.length);
```

A waiting pool step has `kind: "queue"`. Its optional `ahead` counts the
requests for that pool that came before it. Runs that declare a subject
expose it as `run.subject` in detail, list and subscription responses.

On 0.1.14, workflow lists can shorten large results and report a run’s `progress`. Use `workflows.get` for the full result and the run’s open questions. Stock 0.1.15 can also return `children` with summaries of directly invoked runs, including runs omitted from the list. A snapshot or delta may report `unlisted` counts when the recent runs and questions shown omit older entries. `applyWorkflowRunsUpdate` carries the current counts into the merged snapshot.

With `orchestration:operate`, answer an open question through
`workflows.answer` with `{ runId, name, choice }`. Use
`workflows.resume` or `workflows.cancel` with `{ runId }` to resume
a paused run or cancel it.

`workflows.getDefinition` reads definition files with `filesystem:read`.
`workflows.saveDefinition` takes `{ name, source }`, and
`workflows.deleteDefinition` takes `{ name }`. Both need
`terminal:operate` and return `{ changed, problems }`. Check
`problems` after saving to see whether the server could load the change.

## Idempotent operations

| Operation                             | Key                                                    | Behaviour                                                                                  |
| ------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `projects.ensure`                     | normalised `workspaceRoot`                             | returns the existing project, renames it when the title differs, else creates              |
| `projects.ensureScratch`              | the server's Scratch root                              | the server returns its Scratch project, else creates it                                    |
| `threads.ensure`                      | caller-supplied `threadId`                             | returns the existing thread (active or archived), else creates                             |
| `threads.launch`                      | `threadId` + `reuseExistingThread`                     | the server returns the existing thread with `resumed: true`                                |
| `threads.launch` with a first message | `commandId`, `threadId` and `initialMessage.messageId` | repeating an accepted launch with the same IDs and input keeps the original thread and run |
| `threads.startTurn`                   | `commandId` and `messageId` on the same thread         | repeating an accepted send with the same IDs and input follows the original run            |
| `auth.setAccessToken`                 | token                                                  | validates, then stores                                                                     |
| `*.delete`                            | id                                                     | an absent resource resolves without error                                                  |
