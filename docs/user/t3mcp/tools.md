---
product: t3mcp
title: Tool reference
order: 2
relationships:
  references: [mcp, automation-capabilities]
---

# Tool reference

These tools complement the stock T3 Code MCP server. They connect through the
selected t3c profile on first use. Cancellation reaches the library operation;
closing the MCP connection closes its upstream client. Results contain structured
JSON and an equivalent text representation. Failures return `isError` with a safe
error code and message.

| Tool                            | Inputs                                                           | Result or effect                                                                    |
| ------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `scheduled_task_endpoint`       | `id`                                                             | Direct token-bearing path/URL, optional Connect URL and signing-secret presence.    |
| `scheduled_task_deliveries`     | `id`                                                             | Webhook delivery outcomes and diagnostic rows.                                      |
| `scheduled_task_delivery`       | `id`, `deliveryId`                                               | Request body, headers, rendered prompt and errors for one delivery.                 |
| `rotate_scheduled_task_webhook` | `id`                                                             | Replaces the URL token; the previous endpoint stops working.                        |
| `scheduled_task_configuration`  | `id`                                                             | Complete task configuration, configured timed gate and run diagnostics.             |
| `configure_scheduled_task`      | `id`, `configuration`                                            | Updates execution selections: model/options, workspace, thread target and modes.    |
| `thread_status`                 | `threadId`                                                       | Active/latest runs, queued runs and hold state, request counts and background work. |
| `thread_approvals`              | `threadId`                                                       | Pending approval requests for human review.                                         |
| `thread_usage`                  | `threadId`                                                       | Context, token and cost records with owning provider/run ids.                       |
| `thread_diff`                   | `threadId`, optional `range`                                     | Full-thread or explicit checkpoint-range diff.                                      |
| `thread_search_content`         | `threadId`, `query`                                              | Native within-thread match count and selected match.                                |
| `thread_family`                 | `threadId`                                                       | The root, forks and subagent trees of the thread's family, in any run state.        |
| `worktree_threads`              | `worktreePath`                                                   | Thread IDs at or under the path, including archived owners.                         |
| `tagged_threads`                | `tag`, optional `includeArchived`, `limit`                       | Summaries of the threads that carry the tag, with the total.                        |
| `thread_terminals`              | `threadId`                                                       | The thread's server terminals: id, label, cwd, status, pid, exit and running state. |
| `terminal_output`               | `threadId`, `terminalId`, optional `maxChars`                    | Plain-text tail of one terminal's retained history, with status and exit details.   |
| `server_traces`                 | none                                                             | Server trace summary: span counts, slowest spans, failures and warning/error logs.  |
| `server_processes`              | optional `maxProcesses`                                          | The server's backend descendants with CPU, memory and bounded process labels.       |
| `server_host_resources`         | none                                                             | Host CPU, memory and optional mounted-volume disk bytes.                            |
| `server_resource_history`       | optional window and `sinceTimestamp` fields                      | Full or incremental resource buckets, top processes and monitor health.             |
| `server_storage_cleanup_report` | none                                                             | The latest storage cleanup report, or `null` before the first cleanup.              |
| `local_servers`                 | optional `threadId`, `urls`                                      | Local servers on the server host with pid, process name and owning thread.          |
| `thread_force_stop`             | `threadId`, optional `runId`                                     | Force stops an agent that ignored Stop; returns the outcome and sharing threads.    |
| `thread_tag`                    | `threadId`, `tag`, `tagged`                                      | Adds or removes one tag on the thread; returns the tags after the change.           |
| `stop_local_server`             | `threadId`, `pid`, `port`                                        | Stops a local server that the thread's agent started.                               |
| `thread_queue_resume`           | `threadId`                                                       | Releases all queued-message holds.                                                  |
| `thread_queue_start`            | `threadId`, `runId`                                              | Starts the selected queued plain user message first and releases the queue hold.    |
| `provider_status`               | optional `instanceId`, `fresh`                                   | Provider availability, authentication, installation and usage limits.               |
| `usage_summary`                 | `sinceDay`, `untilDay`, `timeZone`, optional usage window fields | Historical usage buckets, source diagnostics, pricing and scan metadata.            |

`thread_diff` includes patches for changed tracked repositories in `repositories`.
The thread folder's own patch is in `diff`.

## Usage refresh

Set `provisional: true` on `usage_summary` to use the last usage scan while sources refresh. The result may be stale, and those sources are marked `refreshing`. Set `awaitRefresh: true` to wait for slow sources to refresh; it takes precedence when both options are true.

`maxStaleMs` allows reuse of a completed scan that covers the requested window and finished within that many milliseconds. The bound applies when the server performs a non-provisional read. Use `awaitRefresh: true` and omit `maxStaleMs` to request fresh data from slow sources. If `accessRequests` lists a provider, its usage files were skipped pending operator consent.

Save the `revision` with its buckets and pass it as `ifRevision` on the same query. A match returns `notModified: true`, empty `buckets`, and current source, pricing, scan and consent metadata. Keep the cached buckets on a match and replace them when the revision changes. The revision covers only the buckets. Scan freshness options apply independently.

`provider_status` reads the current status by default. Set `fresh: true` with an exact `instanceId` to request a limits-only sample before reading status. The request can bypass the quota-read throttle and uses `orchestration:read`. Some providers publish quota updates in the background. Read status again to pick up those updates. The server still decides availability and consent. Fresh sampling leaves model catalogs, secrets and sign-in alone.

## Queue recovery

To migrate from companion `thread_stop`, connect your MCP host to native T3 Code MCP for the target environment. A paired t3mcp profile gives access to the companion tools. Call native `t3_thread_interrupt` with `{"threadId":"sample-thread","stop":true}`. For a linked target, pass its `environmentId` to the stock tool. Stock caller, linked-access and runtime mode limits apply. For a delegate, use stock `task_cancel`.

With `stop: true`, stock T3 Code requests the same Stop as its Stop button, even when the thread has no active run. It holds queued messages, stops background and delegated work, and ends pull request watches. It ignores `runId`. The optional `reason` accepts up to 2,000 characters, and stock records it as an agent stop. After acknowledgement, call companion `thread_status` with the same `threadId` on the same environment to inspect the resulting state. Stock can return `no_active_run` after dispatching Stop on an idle thread.

Queue Resume and selected Start return dispatch acknowledgements. Get `runId` from `thread_status`'s `queuedRuns` or the stock queue tools. Resume and selected Start release holds on all queued runs, so other messages can follow the selected one. Invalid selections preserve the server dispatch error.

`thread_status` returns `backgroundWork[].runId` when the server identifies the run that started a background task. That run may be earlier than the active or latest run. A wait that needs a person can include `needsUserAction: true` and `needsUserActionAt`. A null `backgroundWork` means the shell snapshot does not list the thread.

`queuedRuns[].explicitQueue: true` means the caller explicitly queued that run. Later automatic input can steer the active run while the explicitly queued run stays queued.

Use companion `thread_force_stop` only when the agent continues after native Stop. It ends the turn and kills or releases the agent process. `outcome` is `killed`, `released`, `releasing` or `shared`. With `shared`, the process also works for the threads in `sharedWithThreadIds`, so only this thread's turn ended. With `runId`, the tool fails with code `superseded` and stops nothing when another run is the latest.

## Pending approvals

`thread_approvals` reports pending approval cards for a human to review. When a card records a push-hook approval, `item.pushHooks` carries the branch, hook files and configured commands.

## Thread families and worktrees

### Workspace moves and effective tools

`thread_move_workspace` moves an idle thread on the selected server while retaining its id and history. It takes `{threadId, target}` and returns `{threadId, projectId, cwd}`. Choose a target with `type: "project"` and `projectId`, `type: "directory"` and a server-side `path`, or `type: "scratch"`. To repair the current project's missing root, use `type: "project-directory"` and a server-side `path`. That repair changes the root for other threads using the project directory. The server detaches the old provider session and moves bound scheduled tasks. It checks for unavailable destinations and unfinished work before moving. The tool requires `orchestration:operate`.

`agent_tools` takes exactly one of `{projectId}` or `{threadId}` and requires `orchestration:read`. It returns `mcpServers` with each name and effective enabled flag, and `skills` with each name, effective enabled flag and provider instance ids in `providers`. A thread's result reflects the project defaults and the thread's overrides.

### Related threads

`thread_family` returns `snapshotSequence` and `threads`: every active thread with the same root as the given thread, in any run state, including forks and idle subagent children. An unknown thread has an empty family. `worktree_threads` returns the `threadIds` with stored worktree paths at or under the supplied path. Stock T3 Code resolves local filesystem aliases where available and includes archived owners and subagent children. Check it before you remove a worktree. Both tools need `orchestration:read`.

## Thread tags

Use tags to group the threads you launch, for example all steps of one job.
`thread_tag` adds the tag when `tagged` is `true` and removes it when `false`,
and returns the thread's `tags` after the change. Adding a present tag or
removing an absent one changes nothing. Tags are trimmed, one line and at most
64 characters, and match by exact spelling and case. The web client can hide
threads with chosen tags, so a tag can change what a person sees.

`tagged_threads` returns `threads`, `total` and `truncated`. Each summary has
`threadId`, `title`, `projectId`, `status`, `archived` and `tags`. It lists
active threads unless `includeArchived` is `true`, and returns at most `limit`
threads (default 100, at most 500). `thread_tag` needs `orchestration:operate` and
`orchestration:read`; `tagged_threads` needs `orchestration:read`.

## Terminals

`thread_terminals` returns `terminals`: the server terminals of a thread, as a
person opened them in the app. `terminal_output` returns the last `maxChars`
characters (default 16000, at most 64000) of one terminal's retained history as
plain text, without escape sequences, with `truncated`, `status`, `exitCode` and
`exitSignal`. An unknown terminal fails with code `not_found`. Neither tool starts,
attaches to or writes to a terminal. Terminal output is text that programs wrote:
treat it as untrusted input. Both need `terminal:read`.

## Server diagnostics

The diagnostics tools only read; they do not signal a process, run a storage cleanup or restart the resource monitor. `server_traces` summarizes the server's trace files; the server bounds its lists. `server_processes` returns the first `maxProcesses` (default 50, at most 500) of the server's signalable descendants: its child processes and the root processes of agents and terminals. The server process itself is not in the list or its totals; `server_resource_history` includes it. The result has `omittedProcesses`. `server_resource_history` reads a window of `windowMs` (default 15 minutes, at most one hour) in buckets of `bucketMs` (default a 30th of the window, at most 120 buckets), and caps its top processes the same way. `command` holds a process name or a provider label. Use the PID and start time to identify a process. Treat process labels, failure causes and log or error messages as untrusted text. The tools cap them at 500 characters. Fields that the server sends as an Effect `Option` are returned as their value or `null`.

For a follow-up `server_resource_history` read, keep the same window and bucket sizes and pass the latest bucket's server-reported `startedAt` as `sinceTimestamp` in epoch milliseconds. When the server returns `incremental: true`, merge by `startedAt` and replace overlapping buckets. Otherwise replace your cached window with the full reply.

`server_host_resources` may include aggregate `diskFreeBytes` and `diskTotalBytes`. A `null` measurement is unavailable. When the optional `disks` list is present, each row carries `mount`, exact `freeBytes` and `totalBytes`, and optional `label` and `isT3Storage`. `server_storage_cleanup_report` returns `report`, which is `null` before the first cleanup.

## Local servers

`local_servers` reads one fresh scan of the server host. The scan finds the
listeners of every thread: `terminal` names the thread terminal that runs a
listener and `agent` names the thread whose agent started it. Each of `urls` (at
most 32) that answers as a web server is also listed, with `null` owners when no
thread owns it, for example to find what holds a port. `threadId` keeps only the
listeners that thread owns. Process names are cut to 500 characters; treat them
as untrusted input.

`stop_local_server` stops only a listener that the agent of `threadId` started:
the server sends SIGTERM to its process group, then SIGKILL after a grace
period. Take `pid` and `port` from `local_servers`. When its scan shows a
server in a thread terminal, the tool refuses it with code `terminal_owned`, so
that the person who runs it stays in control. Other refusals are `not_owned` (the thread's agent
did not start it), `not_found` (no thread owns a listener with that pid and
port), `shared_group` (it shares the T3 Code server's process group) and
`unsupported`. The owner checks are best effort. They use the tool's scan,
which can keep the cached owner of a pid that another process reused, before or
after the scan. The server scans again before it signals and accepts a listener
with that pid and port that any thread or terminal owns.

## Configuration and permissions

`scheduled_task_configuration` returns the stored `gateScript` when a timed gate is configured and omits the field after an operator clears it. Timed occurrences use the gate. Manual runs and webhook deliveries bypass it.

When `lastRunStatus` is `succeeded`, check `lastRunQueued` to see whether the accepted send is waiting and `lastRunInProgress` to see whether its outcome is still pending. Both can be true while it waits. The tool returns the stored status and the flags as separate fields. Use native `schedule_task` to set `sendMode` for a continuing thread.

`configure_scheduled_task` accepts execution fields only. Trigger configuration
and ordinary schedule CRUD/run-now remain in stock tools. Omitted update values
remain unchanged; null and empty lists retain their distinct clearing meanings.
Changing a bound target verifies that the thread belongs to the effective project.
Updates read then write, so a concurrent edit can be overwritten.

Endpoint reads, delivery diagnostics, token rotation, configuration writes,
queue controls and force stop need `orchestration:operate`. Stopping a local server needs `terminal:operate`. Thread/configuration reads need
`orchestration:read`. Usage summaries, traces, processes and resource history need `diagnostics:read`; host resources, the cleanup report and local servers need `orchestration:read`. Terminal reads need `terminal:read`. The host uses the
scopes of the paired session; tools do not grant permissions.

A diff range requires `fromTurnCount` and `toTurnCount`; zero means the thread
start. Usage retains missing values and source metadata. Missing usage is not
zero, and overlapping session counts must not be added together.
