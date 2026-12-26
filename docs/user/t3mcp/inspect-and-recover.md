---
product: t3mcp
title: Inspect webhooks and recover queues
order: 3
relationships:
  references:
    - mcp
    - automation-capabilities
---

# Inspect webhooks and recover queues

Use `t3mcp` tools to diagnose scheduled task webhooks, recover stopped or stuck threads, inspect workspace tools and terminals, and poll provider limits or historical usage efficiently. See the [Tool reference](tools.md) for every parameter schema.

![t3code-mcp inspects a webhook endpoint and deliveries, rotates the token, checks thread_status, and resumes a held queue](assets/t3mcp-inspect.gif)

The recording above invokes `scheduled_task_endpoint`, `scheduled_task_deliveries`, `rotate_scheduled_task_webhook`, `thread_status`, and `thread_queue_resume` over stdio against an isolated T3 Code server.

## Inspect and rotate scheduled task webhooks

1. Call `scheduled_task_endpoint` with `{ "id": "<task-id>" }` to read the relative token-bearing path, direct server URL, optional Connect URL, and whether a signing secret is configured.
2. Call `scheduled_task_deliveries` with `{ "id": "<task-id>" }` to list recent delivery outcomes, then pass a delivery ID to `scheduled_task_delivery` to inspect its recorded query, headers, body, truncation marker, rendered prompt, and error details.
3. Call `rotate_scheduled_task_webhook` with `{ "id": "<task-id>" }` to replace the endpoint token immediately. The previous URL stops working.

## Read and update scheduled task execution settings

Call `scheduled_task_configuration` with `{ "id": "<task-id>" }` to read the full execution configuration, including `gateScript` when configured for timed runs. When `lastRunStatus` is `succeeded`, check `lastRunQueued` and `lastRunInProgress` separately to tell whether an accepted send is still waiting or running.

To change only execution settings (`projectId`, nullable `threadId`, `workspaceStrategy`, `modelSelection`, `runtimeMode`, `interactionMode`), call `configure_scheduled_task` with `{ "id": "<task-id>", "configuration": { ... } }`. Omitted fields keep their stored values; `"threadId": null` selects a new thread per run. Changing a bound project or thread validates that the thread belongs to the effective project before saving. Use stock `schedule_task` to edit triggers, prompts, titles, enablement, or `sendMode`.

## Migrate from `thread_stop` and recover held queues

Companion `thread_stop` is retired in favor of native T3 Code Stop:

1. Ensure your MCP host has access to native T3 Code MCP for the target environment.
2. Call native `t3_thread_interrupt` with `{ "threadId": "<thread-id>", "stop": true }` (add `environmentId` for a linked server; use stock `task_cancel` for a delegate). With `stop: true`, stock holds queued messages, stops background and delegated work, and ends pull request watches, even on an idle thread (`no_active_run` is normal on an idle thread).
3. Call companion `thread_status` with `{ "threadId": "<thread-id>" }` to inspect active/latest runs, `queuedRuns` (including `explicitQueue: true` for explicitly queued entries), `queueHeld`, pending request counts, and `backgroundWork` (including originating `runId`, `needsUserAction`, and `needsUserActionAt`).
4. Release the queue hold with `thread_queue_resume` (`{ "threadId": "<thread-id>" }`), or start a specific queued plain user message first with `thread_queue_start` (`{ "threadId": "<thread-id>", "runId": "<run-id>" }`). Both tools release holds on all queued runs and return dispatch acknowledgements.
5. Only when an agent keeps running after native Stop, call `thread_force_stop` with `{ "threadId": "<thread-id>" }` (and optional `runId` to fail with `superseded` if another run became latest). Inspect `outcome` (`killed`, `released`, `releasing`, or `shared`) and `sharedWithThreadIds`.

## Inspect approvals, diffs, families, worktrees, tags, terminals, and local servers

- **Approvals:** Call `thread_approvals` with `{ "threadId": "<thread-id>" }` to inspect pending approval cards, including `item.pushHooks` (branch, hook files, and configured commands) for push-hook approvals.
- **Diffs and search:** Call `thread_diff` with `{ "threadId": "<thread-id>" }` and optional `range: { "fromTurnCount": 0, "toTurnCount": 2 }` (`0` is the thread start) to read the thread folder's `diff` and changed tracked repository patches in `repositories`. Call `thread_search_content` to search within one thread.
- **Workspace moves and agent tools:** Call `thread_move_workspace` on an idle thread with `{ "threadId": "<thread-id>", "target": { "type": "project", "projectId": "<project-id>" } }` (or `type: "directory"`, `type: "scratch"`, or `type: "project-directory"` to repair a missing project root for all threads on that project). Call `agent_tools` with either `{ "projectId": "<project-id>" }` or `{ "threadId": "<thread-id>" }` to inspect effective MCP server and skill switches.
- **Families, worktrees, and tags:** Call `thread_family` to read the root, forks, and subagent tree of a thread. Call `worktree_threads` with `{ "worktreePath": "<path>" }` before removing a worktree to find active, subagent, and archived owners. Call `thread_tag` with `tagged: true` or `false` to manage exact case-sensitive tags, and `tagged_threads` to list matching summaries.
- **Terminals and local servers:** Call `thread_terminals` and `terminal_output` (up to `64000` chars, default `16000`) for read-only plain-text terminal history. Call `local_servers` to scan listeners and `stop_local_server` with `{ "threadId", "pid", "port" }` to stop a listener started by that thread's agent.

## Poll provider limits, historical usage, and server resource history

- **Fresh provider limits:** Call `provider_status` with `{ "instanceId": "<exact-instance-id>", "fresh": true }` to request a limits-only sample before reading status. Some providers update quotas asynchronously; call `provider_status` again to observe background updates.
- **Conditional and provisional usage:** Call `usage_summary` with `sinceDay`, `untilDay`, and `timeZone`. Save the returned `revision` and pass it back as `ifRevision` on repeat queries: a match returns `notModified: true` and empty `buckets` so you can keep cached buckets while refreshing metadata. Use `provisional: true` for low-latency budget polls (check each source's `refreshing` marker), `maxStaleMs` to reuse a recent completed scan, or `awaitRefresh: true` (without `maxStaleMs`) to wait for slow sources.
- **Process labels:** Read `name` for the stock display name when it is present in `server_processes` or `server_resource_history`. Both tools cap `name` and `command` at 500 characters, including the ellipsis on longer values.
- **Incremental server resource history:** Keep `windowMs` and `bucketMs` fixed across calls to `server_resource_history` and pass the latest bucket's `startedAt` as `sinceTimestamp`. When `incremental` is `true`, merge by `startedAt` and replace overlapping buckets; otherwise replace your cached window.
