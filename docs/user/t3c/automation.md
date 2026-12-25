---
product: t3c
title: Schedules, providers and usage
order: 8
relationships:
  references:
    [command-line, docs/specifications/command-line.cli.json, automation-capabilities, profiles]
---

# Manage schedules, providers and usage

Use `t3c` to create and update scheduled tasks, inspect webhook endpoints and deliveries, check live provider status and quota limits, and query historical usage summaries. Every command uses the selected server [profile](auth.md), prints tab-separated lines in text mode or `{data, exitCode, error?}` with `--json`, and follows the standard [exit codes](policy.md). See the [Command-line reference](commands.md#t3c-schedule) for every flag.

![t3c creates a disabled scheduled task, lists and shows it, and prints provider status](assets/automation.gif)

The recording above creates a disabled hourly scheduled task, lists and inspects it with `t3c schedule show`, and checks live provider status with `t3c provider status` against an isolated T3 Code server.

## Scheduled tasks

```sh
t3c schedule list
t3c schedule show <task-id>
t3c schedule create --title 'Sample notes' --prompt 'Summarize the sample notes.' \
  --every 1h --provider codex --model gpt-6-luna --mode approval-required --disabled
t3c schedule update <task-id> --at 09:30 --weekdays 1,3,5
t3c schedule enable <task-id>
t3c schedule disable <task-id>
t3c schedule run <task-id>
t3c schedule delete <task-id>
```

Choose a trigger with `--every <duration>` (at least `1m`), `--at HH:MM` with
optional `--weekdays 0,1,2,3,4,5,6` (Sunday is `0`), or `--webhook`. Fixed times
use the server's local clock. `schedule run` requests an immediate run and
returns the task; it does not wait for the assistant. The server refuses manual
runs of webhook tasks and tasks that are already running.

`schedule show` displays `queued` in its `runs` row while the last accepted send is waiting, and `in progress` once it is underway. `schedule run` appends the same label to its text line when the returned send is pending. In JSON, inspect `lastRunQueued` first, then `lastRunInProgress`. Both may be true while a send waits. `lastRunStatus` can already be `succeeded` because the server accepted the send.

Create needs a title, prompt and trigger. It defaults to enabled; `--disabled`
creates it disabled. A prompt can come from `--prompt` or `--prompt-file <file>`;
`--prompt-file -` reads stdin. Without a project selection, create uses the
selected thread's project, or the scratch project. Model defaults come from the
thread, project or server; runtime mode comes from the server. Use `--mode` when
no server default is available. Interaction mode defaults to `default` and the
workspace defaults to the project root.

Create and update accept a JSON object with `--input <file>` or `--input -` for stdin. Focused flags override matching JSON fields. Only one input can read stdin. The accepted fields are `title`, `prompt`, `enabled`, `schedule`, `projectId`, `threadId`, `threadMode`, `sendMode`, `workspaceStrategy`, `modelSelection`, `runtimeMode`, `interactionMode` and `gateScript`. The server and library set task identity and provenance. A one-time schedule, `{"type": "once", "runAt": "2030-01-31T09:30:00+02:00"}`, goes in `schedule` and needs an ISO date and time with an offset. Servers that report the `oneTimeSchedules` capability accept it; `schedule show` prints it as `once` and the run time.

```sh
t3c schedule create --input - --project <project-id> --provider codex \
  --model gpt-6-luna --mode approval-required <<'JSON'
{
  "title": "Sample webhook",
  "prompt": "Summarize {{body.action}}.",
  "enabled": false,
  "schedule": {
    "type": "webhook",
    "filters": [{"path": "body.action", "op": "equals", "value": "sample"}]
  }
}
JSON

t3c schedule update <task-id> --input - <<'JSON'
{"schedule":{"type":"webhook","signature":null,"filters":[]}}
JSON
```

An update keeps omitted settings. The library reads the existing task and saves
it with the patch, so concurrent edits can overwrite each other. For a webhook,
omitting the signature, delivery-age bound, dedupe or filters keeps that stored
setting. `signature: null` clears the signature check, `maxDeliveryAgeMinutes:
null` clears its bound, and `filters: []` clears filters. An omitted signing
secret keeps the stored secret. Signature input uses `header`, `encoding`
(`hex` or `base64`), `prefix` and an optional `secret` or `secretRef`. Supply
signing values through JSON input; saved tasks return no signing secret. See the
[library API](library-reference.md) for webhook filters and dedupe fields.

### Gate timed runs

Check `t3c server info --json` for `data.environment.capabilities.scheduledTaskGateScripts`. The CLI refuses an explicit gate change with exit `2` when the server lacks that capability. Older servers ignore the gate if it is sent directly through the library.

Set `gateScript` through `--input` with `schedule create` or `schedule update`. The server runs this shell command in the target context before a timed occurrence. Exit zero lets the occurrence proceed. A nonzero exit skips it. Manual runs and webhook deliveries bypass the gate.

```sh
t3c schedule update <task-id> --input - <<'JSON'
{"gateScript":"test -f ready"}
JSON
t3c schedule show <task-id>
```

The `gateScript` text row shows the configured command as a JSON-quoted string. JSON output carries it as `data.gateScript`. Other updates keep the stored command when they omit the field. To clear it, pass `{"gateScript":null}` through `--input`.

### Execution settings

Create and target-changing updates check that a bound thread belongs to the
effective project before saving. This includes a project-only update that keeps
the existing thread. A mismatch exits `2`; failed target reads retain their
normal errors.

Execution selections apply to create and update:

| Selection         | Options                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------- |
| Project           | `--project <id>` or `--project-path <directory>`                                                                |
| Target            | `--thread <id>`; `--thread-mode <mode>`; update also accepts `--new-thread`                                     |
| Model             | `--provider <exact-instance-id>`, `--model <slug-or-alias>`                                                     |
| Model options     | Repeat `--model-option key=value`; `--clear-model-options` starts empty                                         |
| Modes             | `--mode <runtime-mode>`, `--interaction-mode <mode>`                                                            |
| New worktree      | `--worktree`, optional `--base-ref <ref>`, `--branch <name>`, `--start-from-origin` or `--no-start-from-origin` |
| Existing worktree | `--existing-worktree <path>` selects the path and branch advertised by the server                               |
| Project root      | `--root`                                                                                                        |

Model options use the selected model's advertised boolean and select choices.
Explicit entries override inherited entries. On update, option flags use the
stored model unless a provider or model selection changes it. A new worktree's
base ref defaults to `HEAD`; an omitted start-from-origin value stays omitted.
Thread modes are `new_thread`, a thread per run; `continue`, one thread that
keeps its context; and `fresh_session`, one thread that starts each later run in
a new provider session. A one-thread task without `--thread` creates its thread
on the first run. Without a mode, a bound thread selects `continue` and no thread
selects `new_thread`. Update keeps the stored mode, but a thread bound to a
`new_thread` task selects `continue`. `--new-thread` and JSON
`threadId: null` select `new_thread`. `new_thread` with a thread exits `2`.
`schedule show` prints the mode and the thread, or `-` before the first run.
JSON input accepts `threadMode`. JSON objects use the
library's `workspaceStrategy` and `modelSelection` types.

Use `--send-mode auto` or JSON `"sendMode": "auto"` to let a scheduled delivery steer an eligible active run in a continuing thread. Use `queue` to have the delivery wait its turn. New threads and fresh sessions always use queue delivery. Create uses the server default of `queue` when you omit the mode, and update keeps the stored mode. An explicit mode requires the server's `scheduledTaskSendMode` capability. Without it, the command exits `2` before saving. The `sendMode` text row in `schedule show` displays the stored mode and uses `queue` for older records. JSON returns the server's record.

```sh
t3c schedule update <task-id> --send-mode auto
t3c schedule show <task-id>
```

Scheduled worktrees keep Unicode whitespace in the Git ref names supplied
through `--base-ref`, `--branch` or a JSON workspace strategy.

## Webhook endpoints and deliveries

```sh
t3c schedule endpoint <task-id> --json
t3c schedule delivery list <task-id>
t3c schedule delivery show <task-id> <delivery-id> --json
t3c schedule rotate-token <task-id> --json
```

Endpoint data includes `taskId`, relative `path`, direct server `url`, optional
or null `connectUrl`, and `hasSecret`. The path and URLs contain the endpoint
token. A direct URL does not establish public reachability. Without T3 Connect,
`connectUrl` is null. Rotation invalidates the old token and returns
`{task, endpoint}` with the replacement endpoint.

Delivery JSON retains the recorded query, headers, body, truncation marker and
rendered prompt. Text leaves headers to JSON. New delivery outcomes remain
strings. Reading schedules needs `orchestration:read`; mutations, endpoint
lookup and delivery records need `orchestration:operate`. Readers without that
scope do not receive webhook endpoints.

## Provider status

```sh
t3c provider status
t3c provider status <exact-instance-id> --json
t3c provider status <exact-instance-id> --fresh --json
```

Provider status reports installation, authentication, availability and usage limits from the live server configuration. Text marks a provider that needs consent with `usage access required`. JSON preserves `usageLimits.needsUsageAccess`. An unknown exact instance exits `10`.

By default, the command reads the current status. With an exact instance ID, `--fresh` requests a limits-only sample before reading status. This can bypass the server's quota-read throttle. Some providers publish quota updates in the background. Read status again to pick up those updates. The server still decides whether quota data is available and whether consent is required. Both paths use `orchestration:read`. Fresh sampling leaves model catalogs, secrets and sign-in alone.

## Historical usage

```sh
t3c usage summary --since-day 2026-01-01 --until-day 2026-01-02 \
  --time-zone Etc/UTC --json
t3c usage summary --since-day 2026-01-01 --until-day 2026-01-02 \
  --time-zone Etc/UTC --resolution hour \
  --since-time 2026-01-01T08:00:00Z --until-time 2026-01-02T08:00:00Z --await-refresh
```

Both calendar dates and the IANA time zone are required. `--resolution` accepts
`day` or `hour`; hourly queries require valid `--since-time` and `--until-time`
instants spanning more than zero and at most 24 hours. `--await-refresh` waits
for slow source refreshes instead of cached answers. Usage needs
`diagnostics:read`.

Use `--max-stale-ms <milliseconds>` to reuse a completed scan that covers the requested window and is within the supplied age. Give a nonnegative whole number. Zero uses the normal read path. For a fresh read that also waits for slow sources, use `--await-refresh` and omit `--max-stale-ms`.

For recurring budget polls, pass `--provisional` to allow results from the last available scan while sources refresh. These totals may be stale. Check each source's `refreshing` marker before acting on the result. The CLI rejects `--provisional` and `--await-refresh` together before it connects. The server ignores the age bound in provisional mode. Omit both flags and the age bound to use the server's default usage read.

Save the JSON `data.revision` with its buckets, then repeat the same query with `--if-revision <revision>`. A match returns `notModified: true`, empty `buckets` and current source, pricing, scan and consent metadata. Text prints `buckets unchanged` with the metadata lines. Keep the cached buckets on a match and replace them when the server sends buckets for a different revision. The revision covers only bucket content. The scan freshness flags still apply independently.

JSON preserves usage buckets, cost-source provenance, source diagnostics, pricing, scan metadata and `accessRequests`. Text prints each bucket and source separately and names each provider instance with a pending usage-access request. Approve access in T3 Code if you want that provider's transcripts included. Reasoning tokens are part of output tokens. The provider status command reports current limits.
