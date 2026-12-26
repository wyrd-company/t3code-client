---
product: t3c
title: Create and update scheduled tasks
order: 8
relationships:
  references:
    - command-line
    - docs/specifications/command-line.cli.json
    - automation-capabilities
    - profiles
---

# Create and update scheduled tasks

Create, update, gate, enable, run, and delete scheduled tasks on a paired T3 Code server. Every command uses the selected server [profile](auth.md), prints tab-separated lines in text mode or `{data, exitCode, error?}` with `--json`, and follows standard [exit codes](policy.md). See the [Command-line reference](commands.md#t3c-schedule) for every flag, default, and constraint.

![t3c creates a disabled scheduled task, lists it, and inspects it with schedule show](assets/automation.gif)

The recording above runs `t3c schedule create` with explicit provider, model, and runtime mode, then lists the tasks with `t3c schedule list` and inspects the created task with `t3c schedule show` against an isolated T3 Code server.

## Prerequisites

- A paired profile with `orchestration:read` (for `list` and `show`) and `orchestration:operate` (for `create`, `update`, `enable`, `disable`, `delete`, and `run`).

## Create a timed scheduled task

Supply `--title`, a prompt (`--prompt` or `--prompt-file`, with `-` for stdin), and one trigger (`--every <duration>` of at least `1m`, `--at HH:MM` with optional `--weekdays 0,1,2,3,4,5,6` where Sunday is `0`, or `--webhook`). Pass `--disabled` if you want to inspect the task before enabling it:

```sh
t3c schedule create --title 'Sample notes' --prompt 'Summarize the sample notes.' \
  --every 1h --provider codex --model gpt-6-luna --mode approval-required --disabled
```

Fixed times use the server's local clock. Without a project flag, `create` uses the selected thread's project or the server Scratch project. Without a `--thread-mode`, binding a `--thread` selects `continue` and omitting `--thread` selects `new_thread`.

Verify the task was saved:

```sh
t3c schedule list
t3c schedule show <task-id>
```

## Create or update with JSON input

Use `--input <file>` or `--input -` (stdin) for webhook filters, signing secrets, one-time schedules (`{"type": "once", "runAt": "2030-01-31T09:30:00+02:00"}`), or `gateScript`. Focused flags override matching JSON fields, and only one option may read stdin:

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
```

`t3c schedule update <task-id>` keeps omitted settings (because the library reads the stored task and saves the merged patch, concurrent edits can overwrite each other). Pass `null` or `[]` explicitly to clear webhook fields such as `signature`, `maxDeliveryAgeMinutes`, or `filters`:

```sh
t3c schedule update <task-id> --at 09:30 --weekdays 1,3,5
t3c schedule update <task-id> --input - <<'JSON'
{"schedule":{"type":"webhook","signature":null,"filters":[]}}
JSON
```

See the [Scheduled tasks API](library-schedules.md) for webhook filter, dedupe, `workspaceStrategy`, and `modelSelection` field shapes.

## Gate timed runs with `gateScript`

Check `t3c server info --json` for `data.environment.capabilities.scheduledTaskGateScripts` (`t3c` exits `2` when you set a gate on a server without that capability).

Set `gateScript` via `--input` to run a shell command in the target context before each timed occurrence (exit `0` proceeds; nonzero skips; manual runs and webhook deliveries bypass the gate):

```sh
t3c schedule update <task-id> --input - <<'JSON'
{"gateScript":"test -f ready"}
JSON
t3c schedule show <task-id>
```

Pass `{"gateScript":null}` through `--input` to clear the gate.

## Set delivery mode for a continuing thread

On servers advertising `scheduledTaskSendMode`, set `--send-mode auto` (or `"sendMode": "auto"` in JSON) so scheduled deliveries can steer an eligible active run on a continuing thread, or `--send-mode queue` to always queue behind active runs:

```sh
t3c schedule update <task-id> --send-mode auto
t3c schedule show <task-id>
```

New-thread and fresh-session tasks always queue.

## Enable, run immediately, disable, or delete a task

```sh
t3c schedule enable <task-id>
t3c schedule run <task-id>
t3c schedule disable <task-id>
t3c schedule delete <task-id>
```

`t3c schedule run` requests an immediate run and returns without waiting for the assistant (the server refuses manual runs of webhook tasks and already-running tasks). Check `t3c schedule show <task-id>` to confirm whether the last accepted send is still `queued` or `in progress` (`lastRunQueued` and `lastRunInProgress` in `--json`).

To inspect webhook URLs and recorded deliveries, see [Inspect webhooks and deliveries](webhooks.md). To check provider limits and historical usage, see [Check provider limits and historical usage](providers-and-usage.md).
