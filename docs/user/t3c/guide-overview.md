---
product: t3c
title: How the TypeScript library is structured
order: 41
relationships:
  references:
    - library
    - api
---

# How the TypeScript library is structured

`@wyrd-company/t3code-lib` is a standalone TypeScript client for the [T3 Code](https://github.com/pingdotgg/t3code) server. It covers the HTTP API, WebSocket RPC, live streams, and the auth control plane so Node programs can dispatch, inspect, and monitor agent sessions alongside stock T3 Code clients.

## Design principles

- **No Effect dependency.** The library speaks T3 Code's wire formats directly and validates payloads with `zod`. Public operations return standard `Promise` and `AsyncIterable` values.
- **Forward compatibility.** Unknown object keys pass through, unrecognized union variants decode as `{ unknown: true, raw }`, and live streams yield `decode-error` items and continue flowing rather than crashing on newer server events.
- **One credential model.** A single `CredentialStore` holds a bearer token or DPoP-bound session token obtained from pairing, desktop bootstrap, or `t3 auth session issue`. Shared server profiles work identically in the library, `t3c`, and `t3code-mcp` (see [Profiles and credentials](profiles-and-credentials.md)).
- **Orchestration protocol 2.** Socket upgrades and orchestration HTTP routes declare protocol 2 and target stock T3 Code 0.1.18 (`TARGET_T3_CODE_VERSION`), without refusing newer or older compatible servers at runtime.

## WebSocket transport

The client uses the optional peer dependency `ws` when installed and falls back to Node's built-in `WebSocket` otherwise. Install `ws` in production programs that subscribe to busy servers: some Node builds with built-in WebSocket drop compressed frames larger than 4 MiB, whereas `ws` accepts large shell and thread snapshots. Pass `webSocket` in `T3Client.create` to supply a custom WebSocket implementation.

The WebSocket connection opens lazily on the first RPC call or stream and reconnects automatically with exponential backoff (`500 ms × 1.5`, capped at `5 s`, jitter `0.2` by default) and ping/pong health checks (`5 s` interval, `3` missed pongs). Calling `client.close()` stops reconnection and closes active streams.

## Vocabulary

T3 Code speaks orchestration protocol 2:

- **Thread:** A conversation bound to a project and workspace.
- **Run:** One prompt's execution inside a thread. In this library, a **turn** handle (`threads.startTurn`) tracks the run that the server links to a submitted message.
- **Turn items:** Structured records produced during a run, including messages, reasoning, tool calls, approvals, user-input questions, and errors.
- **Projection:** A thread's complete state (thread metadata, messages, runs, turn items, checkpoints, and pending requests).
- **Shell:** A lightweight server-wide snapshot of projects, active threads, and archived threads.

## Client facades

`T3Client.create` wires the HTTP transport, auth client, WebSocket RPC connection, and every domain facade on one root object:

| Facade                  | Purpose                                                                                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `client.auth`           | Session state, pairing-token exchange, WebSocket tickets, pairing links, connected clients, and scopes.                                              |
| `client.server`         | Environment descriptor, server config and provider catalog, provider status, historical usage summary, settings, and config/lifecycle streams.       |
| `client.projects`       | List, get, snapshot, ensure, create, update, and delete projects; Scratch project; project files and search.                                         |
| `client.threads`        | List, get, detail, projection, ensure, launch, update, archive, delete, turns, interrupts, approvals, status, usage, diff, search, and live watches. |
| `client.shell`          | Lightweight snapshot of projects, active and archived threads, thread families, worktree owners, and live shell streams.                             |
| `client.requests`       | Read-only pending approval and user-input requests across every thread.                                                                              |
| `client.vcs`            | Git refs, status, worktrees, and branches.                                                                                                           |
| `client.terminal`       | Open, attach, observe, read, list, write, resize, and close server terminals.                                                                        |
| `client.diagnostics`    | Server traces, process diagnostics, host resources, resource history, and storage cleanup reports.                                                   |
| `client.localServers`   | Discover and watch local listeners on the server host, and stop agent-started listeners.                                                             |
| `client.scheduledTasks` | List, get, create, update, enable, delete, run, and watch scheduled tasks; webhook endpoints, token rotation, and deliveries.                        |
| `client.peerLinks`      | List, link, and unlink peer environments, and answer agent link requests.                                                                            |
| `client.guestShares`    | Create and close guest share links; send or dismiss guest messages.                                                                                  |
| `client.rpc`            | Typed `call` and `stream` for every registered RPC method, plus `callRaw` and `streamRaw` for newer servers.                                         |
| `client.routes`         | Typed `call` and `stream` for every registered HTTP route by name.                                                                                   |

## Next steps

- Follow the [Library quick start](guide-quick-start.md) tutorial to connect and run a turn end to end.
- Read [Sessions, scopes and errors](guide-sessions-and-errors.md) to understand DPoP sessions, capability scopes, and `T3Error` subclasses.
- Browse the generated [Library API](library-reference.md) for every class, method signature, and exported type.
