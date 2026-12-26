---
product: t3c
title: Output, exits and requests
order: 4
relationships:
  references:
    - command-line
    - library
    - releasing
---

# Execution, output and exit codes

`t3c` separates human-readable answers from diagnostics and preserves distinct exit codes so shell scripts and automation harnesses can distinguish completed runs, timeouts, pending approvals, network outages, and authentication failures. See the [Command-line reference](commands.md) for every command and flag.

## Output streams and JSON envelopes

In text execution mode, stdout carries only the assistant's final answer. Progress messages, thread IDs, and warnings go to stderr. When a command fails, stderr ends with one short error line (fitting inside Dagu's 1024-byte error tail), and diagnostic output redacts credentials.

- `t3c thread start` without `--wait` prints the created thread ID on stdout (and `{ "data": { "threadId", "runId", "runtimeMode" }, "exitCode": 0 }` with `--json`).
- Inspection, auth, config, and version commands print their requested output on stdout in text mode, or `{ "data", "exitCode", "error?" }` with `--json`.
- Execution commands (`run`, `thread start --wait`, `thread send`, and `thread wait`) print one JSON object on stdout with `--json` (without `--stream`): `threadId`, `runId`, `state`, `assistantMessage`, `pendingRequests`, `exitCode`, `durationMs`, plus `runtimeMode` on dispatch commands (the mode sent, or `null` when none was sent) and `error` on failure.

Unavailable IDs are `null`. `durationMs` records elapsed invocation time. Failures after dispatch preserve known thread and run IDs, whereas pre-dispatch failures carry no created thread ID. The JSON object always reflects the observed state, including an active run on detach (exit `5`) or pending requests (exit `7`).

`--stream` emits incremental assistant text deltas in text mode (without duplicating the final answer at completion) and newline-delimited JSON events ending with the final `result` event in `--json` mode. JSON streaming (including `requests watch`) is the explicit exception to the single-object `--json` contract.

The final answer comes from the turn outcome's assistant message, falling back to the last assistant item in the transcript (and to the HTTP detail route if the transcript route reports `thread_transcript_too_large`).

## Run lifecycle, timeouts, and signals

`t3c run` has no default run timeout. `--timeout <duration>` bounds waiting on `run`, `thread wait`, and `thread send`, while `--connect-timeout <duration>` (default `30s`) bounds only the initial connection handshake.

`--on-timeout` accepts `detach` or `interrupt`:

- Defaults to `interrupt` for `run` and `thread send`, and `detach` for `thread wait`.
- `detach` leaves the run active, reports the thread ID, and exits `5`.
- `interrupt` sends a library interrupt with `holdQueue`, waits up to five seconds for terminal confirmation, and exits `6` whether or not confirmation arrives. Connection or auth failures during interruption preserve their mapped error and known IDs.

One `SIGINT` / `SIGTERM` scope covers prompt reading, preflight, dispatch, and following for `run`, `thread start` (with or without `--wait`), and `thread send`:

- During preflight, the first signal exits `4` without creating a thread or run (`null` IDs).
- Once a mutation is sent, `t3c` retains its acknowledgement without aborting or retrying it and sends no further mutations. If thread creation or title update completed with no linked run, `t3c` reports the thread ID with a `null` run ID and exits `4`. If a run-linking mutation (`startTurn` or `launch`) was sent, `t3c` waits for the linked run, interrupts that exact run with `holdQueue`, reports both IDs, and exits `4`.
- During following, the first signal interrupts an active run and exits `4`. If the run is already terminal, `t3c` skips interruption, aborts remaining reads, and exits `4` while keeping the run's actual `state` in the JSON envelope.
- A second signal exits immediately. Closing the client frees local resources without deleting any server thread or history.

Pending user-input questions or approval requests fail fast by default: `t3c` exits `7`, prints the request IDs and prompts on stderr (or in `pendingRequests` with `--json`), and leaves the thread open. Pass `--on-request wait` to keep waiting until `--timeout` (if set), or `--approve accept|reject` to auto-decide approvals. User-input questions are never auto-answered; answer them explicitly with `t3c thread respond`.

## Request watch lifecycle

`t3c requests watch` prints one JSON line per pending request on stdout in both text and `--json` modes. Readiness, reconnects (at `--log-level info`), decode warnings, hook output, and the final error line go to stderr. Hook failures never stop the watcher or change its exit code.

- On the first `SIGINT` or `SIGTERM`, the watcher stops reporting, drains hooks for already-printed lines, and exits `4`.
- On a second signal, active hooks are stopped immediately (counted as `stopped`, queued hooks as `notRun`) and the watcher exits `4`.
- Recoverable connection drops keep the watcher running and re-sync pending requests on reconnect. A terminal watch error drains hooks and exits `1`, `2`, `8`, `9`, or `10` (credential rejection after preflight exits `8`).
- With `--json`, a clean or error end after argument parsing appends a final `{ "type": "result", "data": { "reported", "hooks" }, "exitCode", "error?" }` line, where `hooks` is `{ "succeeded", "failed", "stopped", "notRun" }` when `--exec` was used or `null` otherwise.

## Exit codes

| Code | Meaning                                            |
| ---- | -------------------------------------------------- |
| `0`  | Completed                                          |
| `1`  | Unexpected CLI or storage error                    |
| `2`  | Usage error                                        |
| `3`  | Run failed or rolled back                          |
| `4`  | Interrupted or cancelled, including by signal      |
| `5`  | Timed out; run still active and thread ID reported |
| `6`  | Timed out and the CLI interrupted the run          |
| `7`  | Blocked on a user-input or approval request        |
| `8`  | Server unreachable or connection lost              |
| `9`  | Credential rejected or required scope missing      |
| `10` | Thread, project, or model not found                |
| `11` | Thread, command, or message ID refused             |

`t3c` never emits exit code `124`. Pre-dispatch failures (`2`, `8`, `9`, `10`) create no thread. Post-dispatch failures preserve any created thread ID and never blindly retry a launch after an ambiguous transport error.

## Failure mapping

`t3c` maps errors by library error class, stable code, and typed record rather than message text (see [Errors API](library-errors.md)). Local config and credential backend I/O (`T3StorageError`, code `storage`) and malformed stored credentials (`T3DecodeError`) exit `1`, while transport failures (`T3ConnectionError`, code `connection`) exit `8`. Stored token contents are never printed.

| Surface                                                                                                  | Library or error evidence                                                       | CLI result                                                            |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Bad command, flag, duration, or conflicting/blank input                                                  | Commander validation or caller-input `T3PreconditionError`                      | `2`; no dispatch                                                      |
| Missing connection/current profile, unknown switch/logout name, invalid URL, or malformed profile config | Profile-operation `T3PreconditionError`                                         | `2`; no dispatch                                                      |
| Unreadable prompt/config/credential file or failed config/credential write                               | `T3StorageError` (`storage`), credential `T3DecodeError`, or CLI file I/O error | `1`; preserve known profile/thread identity                           |
| Rejected or expired token, or denied grant                                                               | `T3AuthError`, `auth_invalid`, or `insufficient_scope`                          | `9`; include required scope when available                            |
| Missing selected thread, project, or model                                                               | `T3NotFoundError` or typed resource-not-found RPC record                        | `10`                                                                  |
| ID conflict or previously rejected command                                                               | Typed launch or dispatch refusal, or replay with a different message ID         | `11` with `id_conflict`                                               |
| Network outage, failed open, closed/lost connection, or unusable protocol                                | `T3ConnectionError`                                                             | `8`                                                                   |
| Connect deadline exceeded                                                                                | Transport `open_failed` or connection-wait `T3TimeoutError`                     | `8`                                                                   |
| Run deadline exceeded                                                                                    | CLI run deadline or run-wait `T3TimeoutError`                                   | `5` for detach; `6` after interruption                                |
| Caller cancellation or signal                                                                            | `T3InterruptedError` or observed interrupted/cancelled state                    | `4`                                                                   |
| Failed or rolled-back execution                                                                          | `TurnOutcome.state`                                                             | `3`                                                                   |
| Pending question or approval                                                                             | Pending runtime request                                                         | `7` unless `--on-request wait` or `--approve` handles it              |
| Typed dispatch refusal                                                                                   | `T3RpcError`                                                                    | `9`/`10` for auth/not-found; `3` for execution failure; `1` otherwise |
| Server HTTP failure, malformed response, or RPC defect                                                   | `T3HttpError`, `T3DecodeError`, or `T3RpcDefectError`                           | `1` unless a specific mapping above applies                           |
| Unexpected local failure                                                                                 | CLI error boundary                                                              | `1`                                                                   |
