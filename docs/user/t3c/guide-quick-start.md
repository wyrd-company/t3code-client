---
product: t3c
title: Library quick start
order: 40
relationships:
  references:
    - library
    - api
---

# Build your first `@wyrd-company/t3code-lib` client

In this tutorial, we install `@wyrd-company/t3code-lib`, connect to a T3 Code server, ensure a project and thread exist, send a prompt while streaming turn events, and close the client cleanly.

We need Node >=22.16, a reachable stock T3 Code 0.1.18 server (orchestration protocol 2), and a valid session token (for example from `t3 auth session issue --ttl 1h --token-only`). See [How the TypeScript library is structured](guide-overview.md) for the client architecture and facade list.

Download the complete runnable script: [`library-quickstart.mjs`](examples/library-quickstart.mjs).

![Running library-quickstart.mjs against an isolated T3 Code server](assets/library-quickstart.gif)

The recording above runs `library-quickstart.mjs` against an isolated T3 Code server, printing the server environment descriptor, ensured project ID, created thread, and turn completion result.

## 1. Install the library and `ws`

Let's create a project directory and install `@wyrd-company/t3code-lib` together with its optional `ws` peer dependency:

```sh
pnpm init
pnpm add @wyrd-company/t3code-lib ws
```

Installing `ws` lets the client receive large compressed shell and thread snapshots reliably across Node versions (see [WebSocket transport](guide-overview.md#websocket-transport)).

## 2. Connect and read the server environment

Now let's create `quickstart.mjs` and connect to the server using `T3Client.create`. Replace `http://127.0.0.1:3773` with your server URL and supply your token through `T3_TOKEN`:

```js
import crypto from "node:crypto";
import { T3Client, providerInstanceId, threadId } from "@wyrd-company/t3code-lib";

const client = T3Client.create({
  baseUrl: process.env.T3_SERVER_URL ?? "http://127.0.0.1:3773",
  accessToken: process.env.T3_TOKEN,
  clientLabel: "example-app",
});

try {
  const environment = await client.server.environment();
  console.log(
    JSON.stringify({
      label: environment.label,
      serverVersion: environment.serverVersion,
      protocol: environment.orchestrationProtocolVersion,
    }),
  );
} finally {
  await client.close();
}
```

Run it with `T3_SERVER_URL` and `T3_TOKEN` set in your environment:

```sh
T3_SERVER_URL=http://127.0.0.1:3773 T3_TOKEN="$SESSION_TOKEN" node quickstart.mjs
```

```json
{ "label": "sample-environment", "serverVersion": "0.1.18", "protocol": 2 }
```

Notice that `client.close()` runs inside `finally` so the WebSocket transport and timers shut down cleanly even on error.

## 3. Ensure a project and thread

Now let's extend the `try` block to resolve or create a project for a workspace directory on the server (`T3_WORKSPACE`) and ensure a thread inside it. Replace `<provider-instance-id>` and `<model-slug>` with values from your server's provider catalog (for example `codex` and `gpt-6-luna`):

```js
const project = await client.projects.ensure({
  workspaceRoot: process.env.T3_WORKSPACE ?? "/srv/sample",
  title: "sample",
});
console.log(JSON.stringify({ projectId: project.id, title: project.title }));

const thread = await client.threads.ensure({
  threadId: threadId(`thread-${crypto.randomUUID()}`),
  projectId: project.id,
  title: "Sample conversation",
  modelSelection: {
    instanceId: providerInstanceId("<provider-instance-id>"),
    model: "<model-slug>",
  },
  runtimeMode: "auto",
});
```

`projects.ensure` is idempotent on `workspaceRoot`, and `threads.ensure` is idempotent on the `threadId` we supply.

## 4. Start a turn and stream events

Now let's dispatch a prompt with `client.threads.startTurn`, stream assistant deltas as they arrive, handle any approval or user-input requests, and await `turn.completion`:

```js
const turn = await client.threads.startTurn({
  threadId: thread.id,
  text: "Reply with HELLO only.",
});

let wroteDelta = false;
let endedWithNewline = true;
for await (const item of turn.events()) {
  switch (item.kind) {
    case "assistant-delta":
      process.stdout.write(item.delta);
      wroteDelta = true;
      endedWithNewline = item.delta.endsWith("\n");
      break;
    case "approval-requested":
      await client.threads.respondToApproval({
        threadId: thread.id,
        requestId: item.requestId,
        decision: "accept",
      });
      break;
    case "user-input-requested":
      await client.threads.respondToUserInput({
        threadId: thread.id,
        requestId: item.requestId,
        answers: Object.fromEntries(item.questions.map((q) => [q.id, "yes"])),
      });
      break;
  }
}
if (wroteDelta && !endedWithNewline) process.stdout.write("\n");

const outcome = await turn.completion;
console.log(JSON.stringify({ threadId: thread.id, state: outcome.state }));
```

Run the complete script:

```sh
T3_SERVER_URL=http://127.0.0.1:3773 T3_TOKEN="$SESSION_TOKEN" T3_WORKSPACE=/srv/sample \
  T3_PROVIDER=codex T3_MODEL=gpt-6-luna node quickstart.mjs
```

```text
{"label":"sample-environment","serverVersion":"0.1.18","protocol":2}
{"projectId":"project-1","title":"sample"}
HELLO
{"threadId":"thread-1","state":"completed"}
```

## What we built and where to go next

We connected a Node program to a T3 Code server with `@wyrd-company/t3code-lib`, ensured a project and thread, streamed a live turn, and shut down the client cleanly.

- Understand the library's design principles, vocabulary, and complete facade list in [How the TypeScript library is structured](guide-overview.md).
- Use `ProfileManager`, DPoP-bound sessions, scopes, and typed `T3Error` handling in [Sessions, scopes and errors](guide-sessions-and-errors.md).
- Launch worktrees, inspect thread runs, and use durable workflows in [Working with threads](guide-threads.md).
- Look up every class, method signature, and exported type in the [Library API](library-reference.md).
