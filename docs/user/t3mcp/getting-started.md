---
product: t3mcp
title: Getting started
install: true
order: 1
relationships:
  references:
    - mcp
    - automation-capabilities
    - profiles
---

# Set up `t3mcp` and run your first tool

In this tutorial, we verify that `@wyrd-company/t3code-mcp` runs locally, connect it to a paired `t3c` server profile in Claude Code, and call `provider_status` and `server_host_resources` to inspect our T3 Code server.

We need Node >=22.16 and a stock T3 Code 0.1.17 server (orchestration protocol 2).

![t3code-mcp lists its 31 tools and answers provider_status and server_host_resources over stdio](assets/t3mcp-setup.gif)

The recording above runs `t3code-mcp tools` to list the 31 registered companion tools and invokes `provider_status` and `server_host_resources` over stdio against an isolated T3 Code server.

## 1. Pair a `t3c` profile

`t3mcp` connects using the same saved profiles as `t3c`.

t3mcp uses the direct route: pair its profile with the server's own address. If people share the server through [t3c-proxy](https://github.com/wyrd-company/t3code-proxy), do not pair t3mcp with a person's hostname, because a hostname is for the messages of one person.

If we do not have a saved profile yet, let's pair one with `t3c` (replacing `<pairing-link>` with a link from `t3 pair` or `t3 auth pairing create`):

```sh
t3c auth pair '<pairing-link>' --name sample --renewable
```

```text
Paired sample (https://server.example).
```

Passing `--renewable` on a compatible server lets `t3mcp` automatically renew eligible tokens whenever it authenticates.

## 2. Check the `t3code-mcp` executable

Now let's verify that `npx` can run `@wyrd-company/t3code-mcp` and print its tool inventory without opening a network connection:

```sh
npx -y @wyrd-company/t3code-mcp tools
```

```json
{"tools":["scheduled_task_endpoint","scheduled_task_deliveries",...,"provider_status","usage_summary"]}
```

Notice that `t3code-mcp tools` prints one JSON object listing all 31 companion tools and exits `0`.

## 3. Add `t3mcp` to your MCP host

Now let's add `t3mcp` to Claude Code's project configuration file (`.mcp.json`), replacing `sample` with our saved profile name (or use the install selector above for Claude Desktop, Codex, Cursor, OpenCode, Pi, Antigravity, or generic JSON):

```json
{
  "mcpServers": {
    "t3mcp": {
      "command": "npx",
      "args": ["-y", "@wyrd-company/t3code-mcp", "--profile", "sample"]
    }
  }
}
```

See [Configure MCP hosts and profiles](configure-hosts.md) for every host's configuration file path, global installs, direct `--server`/`--credentials` overrides, and building from source.

## 4. Call a companion tool

Now restart or reload our MCP host so it discovers the `t3mcp` server. `t3mcp` connects lazily on the first tool call.

Ask our MCP host to call `provider_status` with `{}` (no arguments):

```json
{}
```

The tool returns structured JSON listing every configured provider's authentication, availability, and usage limits:

```json
{
  "providers": [
    {
      "instanceId": "codex",
      "provider": "codex",
      "status": "ready",
      "enabled": true
    }
  ]
}
```

Next, call `server_host_resources` with `{}` to read the server host's CPU, memory, and disk availability:

```json
{
  "cpuUtilization": 0.12,
  "cpuCount": 8,
  "memoryAvailableBytes": 12884901888,
  "memoryTotalBytes": 17179869184
}
```

## What we built and where to go next

We verified `@wyrd-company/t3code-mcp`, wired it into our MCP host against a paired `t3c` profile, and inspected live provider status and host resources.

- Configure other MCP hosts, profile overrides, or a source build in [Configure MCP hosts and profiles](configure-hosts.md).
- Diagnose scheduled task webhooks, migrate from `thread_stop`, recover held queues, and poll usage efficiently in [Inspect webhooks and recover queues](inspect-and-recover.md).
- Understand the boundary between stock T3 Code MCP and `t3mcp`, required scopes, and untrusted data handling in [How t3mcp complements stock T3 Code MCP](overview.md).
- Look up every tool's exact input schema and effect in the [Tool reference](tools.md).
