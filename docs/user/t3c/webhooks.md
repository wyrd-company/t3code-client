---
product: t3c
title: Inspect webhooks and deliveries
order: 11
relationships:
  references:
    - command-line
    - docs/specifications/command-line.cli.json
    - automation-capabilities
    - profiles
---

# Inspect scheduled task webhooks and deliveries

Read a webhook task's direct endpoint URL, inspect recorded webhook deliveries, and rotate the endpoint token with `t3c`. See [Create and update scheduled tasks](automation.md) to create a webhook task and the [Command-line reference](commands.md#t3c-schedule-endpoint) for every flag.

![t3c reads a webhook endpoint, lists deliveries, and rotates the webhook token](assets/webhooks.gif)

The recording above reads a webhook task's endpoint URL with `t3c schedule endpoint --json`, lists its deliveries with `t3c schedule delivery list`, and rotates the endpoint token with `t3c schedule rotate-token --json` against an isolated T3 Code server (with endpoint tokens redacted).

## Prerequisites

- A paired server [profile](auth.md) with the `orchestration:operate` scope. Read-only credentials do not receive webhook endpoints or delivery records.

## Read the webhook endpoint

Print the endpoint URL and signing-secret status for a webhook task, replacing `<task-id>` with the ID from `t3c schedule list`:

```sh
t3c schedule endpoint <task-id> --json
```

The JSON `data` object returns `taskId`, the token-bearing relative `path`, the direct server `url`, `connectUrl` (`null` when T3 Connect is not configured), and `hasSecret`. Treat `path`, `url`, and `connectUrl` as credentials because they embed the endpoint token. A direct `url` is reachable only from networks that can reach the selected server.

## List and inspect recorded deliveries

List recent deliveries for a webhook task, then inspect one delivery by ID:

```sh
t3c schedule delivery list <task-id>
t3c schedule delivery show <task-id> <delivery-id> --json
```

Text output summarizes delivery status and errors without printing headers. Use `--json` to inspect the full recorded query, headers, body, truncation marker, and rendered prompt. Treat delivery payloads and headers as untrusted input.

## Rotate the webhook URL token

Replace the endpoint token when rotating credentials or after an exposure:

```sh
t3c schedule rotate-token <task-id> --json
```

Rotation invalidates the previous URL immediately and returns `{task, endpoint}` with the replacement endpoint. Update your webhook sender with the new URL and verify the next delivery appears in `t3c schedule delivery list <task-id>`.
