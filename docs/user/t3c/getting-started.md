---
product: t3c
title: Getting started
order: 1
relationships:
  references:
    - command-line
    - profiles
    - releasing
---

# Run your first conversation with t3c

In this tutorial, we install `t3c`, pair a named profile with a T3 Code server, start a thread, wait for the assistant's reply, continue the same thread, and list our projects and threads.

We need Node >=22.16 and access to a stock T3 Code 0.1.17 server (orchestration protocol 2).

![t3c pairs a profile, starts and waits for a thread, and lists projects](assets/demo.gif)

The recording above shows the workflow we will walk through: pairing a profile over stdin, starting a thread with `--json`, waiting for its answer, continuing the conversation, and listing projects and threads.

## 1. Install `t3c`

Let's install the CLI globally with npm:

```sh
npm install -g @wyrd-company/t3code-cli
```

Confirm the executable is available:

```sh
t3c --version
```

```text
t3c 0.3.3
```

(If you prefer Homebrew on macOS or Linux, install with `brew install wyrd-company/tools/t3c` and upgrade later with `brew update && brew upgrade wyrd-company/tools/t3c`.)

## 2. Pair a server profile

On the T3 Code server host, create a single-use pairing link with `t3 pair` or `t3 auth pairing create`.

`t3c` uses the direct route: pair its profile with the server's own address. If people share the server through [t3c-proxy](https://github.com/wyrd-company/t3code-proxy), do not pair `t3c` with a person's hostname. A message that `t3c` sends there ends with that person's byline.

Now let's pair the server as a profile named `demo`, replacing `<pairing-link>` with the link printed by the server:

```sh
t3c auth pair '<pairing-link>' --name demo
```

```text
Paired demo (https://server.example).
```

`t3c` validates the credential before saving the profile and makes the first paired profile current. See [Profiles and credentials](profiles-and-credentials.md) for how profiles and credentials are stored separately.

## 3. Check the server connection

Now let's verify that `t3c` can reach our paired server and check protocol compatibility:

```sh
t3c version
```

```text
cli: 0.3.3
library: 0.12.0
target: 0.1.17
server: {"version":"0.1.17","protocol":2,"verdict":"match"}
sources: {"server":"profile","credentials":"profile"}
url: https://server.example
```

Notice that `t3c version` reports the CLI, library, and target versions along with the live server version and an informational verdict (`match`, `newer`, or `older`).

## 4. Start a thread and read the reply

Now let's send a prompt to the server and wait for the answer, replacing `<model-slug>` with a model listed by `t3c server info` (for example `gpt-6-luna`):

```sh
t3c run 'Reply with HELLO only.' --model <model-slug>
```

```text
HELLO
```

Notice that stdout contains only the assistant's reply (`HELLO`), while progress lines and the created thread ID go to stderr. This separation makes `t3c` easy to pipe in shell scripts (see [Execution, output and exit codes](policy.md)).

We can also pipe a prompt over stdin and capture the created thread ID in JSON mode with `t3c thread start`:

```sh
printf 'List three basic colors.\n' | t3c thread start --model <model-slug> --json
```

```json
{ "data": { "threadId": "thread-1", "runId": "run-1", "runtimeMode": "auto" }, "exitCode": 0 }
```

Now let's wait for that run to finish, replacing `<thread-id>` with the `threadId` printed above:

```sh
t3c thread wait <thread-id>
```

```text
Red, blue, and yellow.
```

## 5. Continue the thread and inspect results

Now let's send a follow-up prompt to the same thread with `--thread`:

```sh
t3c run --thread <thread-id> 'Put the colors in alphabetical order.'
```

```text
Blue, red, and yellow.
```

Finally, let's list the server's threads and read the last assistant message back from our thread:

```sh
t3c thread list
```

```text
<thread-id>	idle	List three basic colors.
```

```sh
t3c thread read <thread-id> --last
```

```text
Blue, red, and yellow.
```

## What we built and where to go next

We installed `t3c`, paired a named profile against a T3 Code server, checked connectivity, ran and continued a conversation, and inspected the thread list and transcript.

- Manage multiple servers, renewable DPoP sessions, or Vault storage in [Auth and profiles](auth.md).
- Look up every command, flag, and default in the [Command-line reference](commands.md).
- Understand JSON envelopes, streaming, signals, and exit codes in [Execution, output and exit codes](policy.md).
- Automate approval reviews in [Send approvals to a reviewer thread](watch-approvals.md), scheduled tasks in [Schedules, providers and usage](automation.md), or Dagu pipelines in [Dagu harness](dagu.md).
- Build a Node integration with the TypeScript library in [Library quick start](guide-quick-start.md).
