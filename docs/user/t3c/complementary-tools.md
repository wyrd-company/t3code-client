---
product: t3c
title: MCP integration
order: 7
relationships:
  references:
    - mcp
    - profiles
---

# How `t3c` and `t3mcp` work together

`t3c` drives T3 Code from your terminal and shell automation, while [t3mcp](https://wyrd.foo/tools/t3mcp) exposes complementary read-only diagnostics, webhook inspection, execution-only schedule configuration, and queue recovery tools to MCP hosts such as Claude Code, Codex, Cursor, and Antigravity.

Both tools share the same profile registry and credential store (see [Profiles and credentials](profiles-and-credentials.md)). Pair a server once with `t3c auth pair` (see [Auth and profiles](auth.md)), then pass `--profile <name>` to `t3code-mcp` so both tools authenticate against the same server and renew eligible DPoP sessions automatically.

Read the [t3mcp setup tutorial](https://wyrd.foo/docs/t3mcp/getting-started) and the [t3mcp tool reference](https://wyrd.foo/docs/t3mcp/tools) to configure your MCP host and browse all 31 companion tools.
