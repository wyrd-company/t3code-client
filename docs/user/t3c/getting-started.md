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

We need Node >=22.16 and access to a stock T3 Code 0.1.18 server (orchestration protocol 2).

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
target: 0.1.18
server: {"version":"0.1.18","protocol":2,"verdict":"match"}
sources: {"server":"profile","credentials":"profile"}
url: https://server.example
```

Notice that `t3c version` reports the CLI, library, and target versions along with the live server version and an informational verdict (`match`, `newer`, or `older`).

## 4. Start a thread and wait for its reply

Now let's pipe a prompt over stdin to `t3c thread start` with `--json` so we capture the created thread ID, replacing `<model-slug>` with a model listed by `t3c server info` (for example `gpt-6-luna`):

```sh
printf 'List three basic colors.\n' | t3c thread start --model <model-slug> --json
```

```json
{ "data": { "threadId": "thread-1", "runId": "run-1", "runtimeMode": "auto" }, "exitCode": 0 }
```

Now let's wait for that run to finish, replacing `<thread-id>` with the `threadId` returned above:

```sh
t3c thread wait <thread-id>
```

```text
Red, blue, and yellow.
```

Notice that stdout contains only the assistant's reply, while progress lines and the thread ID go to stderr. This separation makes `t3c` easy to pipe in shell scripts (see [Execution, output and exit codes](policy.md)).

## 5. Continue the thread and inspect projects and threads

Now let's send a follow-up prompt to the same thread with `t3c run --thread`:

```sh
t3c run --thread <thread-id> 'Put the colors in alphabetical order.'
```

```text
Blue, red, and yellow.
```

Pass `--fresh-context` to `t3c run --thread` or `t3c thread send` to start a new provider session inside the same thread without prior model context while keeping the visible transcript.

Now let's list the projects and threads on the server:

```sh
t3c project list
```

```text
project-1	No project	/workspace/scratch
```

```sh
t3c thread list
```

```text
<thread-id>	completed	List three basic colors.
```

Finally, let's read the last assistant message back from our thread:

```sh
t3c thread read <thread-id> --last
```

```text
Blue, red, and yellow.
```

## What we built and where to go next

We installed `t3c`, paired a named profile against a T3 Code server, checked connectivity, started and continued a conversation, and listed projects, threads, and the final message.

- Manage multiple servers, renewable DPoP sessions, or Vault storage in [Auth and profiles](auth.md).
- Look up every command, flag, and default in the [Command-line reference](commands.md).
- Choose IDs in advance and [retry a thread start or send](dagu.md#retry-a-thread-start-or-send) safely after losing the reply.
- Understand JSON envelopes, streaming, signals, and exit codes in [Execution, output and exit codes](policy.md).
- Automate approval reviews in [Send approvals to a reviewer thread](watch-approvals.md), scheduled tasks in [Create and update scheduled tasks](automation.md), webhooks in [Inspect webhooks and deliveries](webhooks.md), provider usage in [Check provider limits and historical usage](providers-and-usage.md), or Dagu pipelines in [Dagu harness](dagu.md).
- Build a Node integration with the TypeScript library in [Library quick start](guide-quick-start.md).
