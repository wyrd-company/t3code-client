---
product: t3c
title: Dagu harness
order: 5
relationships:
  references:
    - command-line
    - library
    - releasing
---

# Run `t3c` as a Dagu custom harness

Configure Dagu to invoke `t3c run` with prompts on stdin, masked `T3_TOKEN` and `T3_SERVER_URL` secrets, pushback continuation on the same thread, and distinct timeout exit codes. See the [Command-line reference](commands.md) for `t3c run` flags and [Execution, output and exit codes](policy.md) for exit code semantics.

![Dagu runs the new-thread, continuation, and timeout workflows with t3c run against an isolated T3 Code server](assets/dagu-workflow.gif)

The recording above runs the published `dagu-verification.yaml` and `dagu-continuation.yaml` examples with `dagu start` against an isolated T3 Code server: starting a new thread (`SAMPLE`), continuing that same thread (`NEXT`), and verifying the 1-second CLI timeout interruption (`exit status 6`, outer Dagu exit `1`).

## Configure the harness block

The Dagu custom harness starts one `t3c run` process, supplies its prompt on stdin, and reads the final assistant message from stdout. Progress and thread IDs go to stderr. The harness preserves the exit codes from `t3c run` (`0` through `10`). Exit code `124` remains Dagu's own timeout code.

```yaml
binary: t3c
prefix_args: [run]
prompt_mode: stdin
with:
  model: gpt-6-luna
  project-path: /workspace/project
  timeout: 5m
```

Pass `T3_TOKEN` and `T3_SERVER_URL` through Dagu's masked `secrets` entries. `t3c` resolves them through the shared profile contract (see [Profiles and credentials](profiles-and-credentials.md)). An explicit `--server` or `--credentials` flag overrides the corresponding environment variable, and `T3_TOKEN` alone uses the current profile's server.

To continue an existing conversation in a pushback step, pass `thread: <thread-id>` instead of `project-path`. Thread IDs printed on stderr remain available even when a run detaches, times out, blocks on a request, or loses its connection.

Without `--timeout`, `t3c run` waits indefinitely. The CLI `--timeout` (which interrupts the run with `holdQueue` and exits `6`) and Dagu's own timeout (which signals the process, exiting `4` on the first signal) are independent controls. User-input requests always require explicit replies via `t3c thread respond`.

## Retry a thread start or send

When a job needs to record a thread ID before the thread exists, use `t3c thread start --thread-id`. Save the IDs and the rest of the invocation before dispatch so the job can recover after losing the reply.

```sh
t3c thread start --thread-id sample-thread --command-id sample-start-1 \
  --message-id sample-message-1 --model gpt-6-luna --json 'List three basic colors.'
t3c thread send sample-thread --command-id sample-send-2 \
  --message-id sample-message-2 --json 'Put them in alphabetical order.'
```

To recover an accepted command, repeat it on the same server with the same arguments. T3 Code keeps the original thread and message and the CLI reports the original run. Elapsed time and streaming output describe each invocation. Use a fresh command ID and message ID for each new prompt, and a fresh thread ID for each new thread.

Pass `--command-id` whenever you pass `--message-id`. With `--command-id`, an omitted message ID takes the command ID's value, as does an omitted thread ID on `thread start`. If a command returns exit `11` with `error.code` set to `id_conflict`, choose fresh IDs for new work. To retry an accepted command, reuse its original IDs. See the [command-line reference](commands.md#t3c-thread-start) for the full options.

## Run the sample Dagu workflows

Download the two sample workflow files:

- [New-run workflow (`dagu-verification.yaml`)](examples/dagu-verification.yaml)
- [Continuation workflow (`dagu-continuation.yaml`)](examples/dagu-continuation.yaml)

### Prerequisites

- Dagu with `harness.run` support (verified with Dagu 2.20.1, Node 24.22.0, and stock T3 Code).
- `t3c` on `PATH` and an available protocol 2 T3 Code server with provider access for `gpt-6-luna`.
- `SAMPLE_T3_TOKEN` and `SAMPLE_T3_SERVER_URL` exported in your shell environment from your secret store. The sample workflows map those variables to masked `T3_TOKEN` and `T3_SERVER_URL` secrets so token values stay out of command arguments, YAML, and logs.

For isolated testing, run against a dedicated server, profile, project directory, and fresh temporary Dagu home with inherited `DAGU_*`, `T3_LIVE_*`, `T3_TOKEN`, `T3_SERVER_URL`, and `T3CODE_HOME` variables cleared.

### 1. Run a new-thread workflow

Copy the downloaded sample files into a fresh temporary Dagu home, replacing `/workspace/sample` with an existing absolute project directory on your server:

```sh
dagu_home=$(mktemp -d /tmp/sample-dagu-XXXXXX)
cp dagu-verification.yaml "$dagu_home/sample-success.yaml"
cp dagu-continuation.yaml "$dagu_home/sample-continuation.yaml"
cp dagu-verification.yaml "$dagu_home/sample-timeout.yaml"

dagu --dagu-home "$dagu_home" validate "$dagu_home/sample-success.yaml"
dagu --dagu-home "$dagu_home" start --run-id sample-success \
  --params '{"PROJECT":"/workspace/sample","PROMPT":"Reply SAMPLE only.","TIMEOUT":"120s"}' \
  "$dagu_home/sample-success.yaml"
dagu --dagu-home "$dagu_home" history sample-success --format json
```

`dagu-verification.yaml` requires `PROJECT` (its blank default is not a valid project). Dagu sends the prompt on stdin to `t3c run --model gpt-6-luna --project-path <project> --timeout 120s`. A successful run prints `SAMPLE` on stdout, a `Thread:` ID on stderr, and a succeeded Dagu step.

### 2. Continue the same thread

Read the `Thread:` ID from stderr of the first run and replace `<thread-id>` below. `dagu-continuation.yaml` requires `THREAD` and omits `PROJECT` and `project-path` so the thread keeps its workspace:

```sh
dagu --dagu-home "$dagu_home" validate "$dagu_home/sample-continuation.yaml"
dagu --dagu-home "$dagu_home" start --run-id sample-continuation \
  --params '{"THREAD":"<thread-id>","PROMPT":"Pushback: replace the answer with NEXT only.","TIMEOUT":"120s"}' \
  "$dagu_home/sample-continuation.yaml"
dagu --dagu-home "$dagu_home" history sample-continuation --format json
```

Expect `NEXT` on stdout and the same thread ID on stderr. Dagu may warn that the continuation step has no `working_dir`; `t3c` uses the existing thread's workspace on the server.

### 3. Verify timeout interruption

Run the new-run workflow with a 1-second CLI timeout against the same project directory:

```sh
dagu --dagu-home "$dagu_home" validate "$dagu_home/sample-timeout.yaml"
dagu --dagu-home "$dagu_home" start --run-id sample-timeout \
  --params '{"PROJECT":"/workspace/sample","PROMPT":"Use the shell tool to sleep 30 seconds, then reply SAMPLE only.","TIMEOUT":"1s"}' \
  "$dagu_home/sample-timeout.yaml"
dagu --dagu-home "$dagu_home" history sample-timeout --format json
```

Default timeout interruption exits `6` from `t3c` with empty stdout, a `Thread:` ID, and the final stderr line `t3c: Timed out; interruption requested.`. Dagu records a failed step with `exit status 6` and returns outer launcher exit `1` (neither is `124`).

### Clean up

Keep only sanitized invocation logs and run records—an entire Dagu home contains generated authentication material and should not be archived as evidence. After testing, delete or stop test threads on your server and remove the temporary `$dagu_home` directory.
