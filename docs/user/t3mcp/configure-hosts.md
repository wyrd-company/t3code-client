---
product: t3mcp
title: Configure MCP hosts and profiles
order: 2
relationships:
  references:
    - mcp
    - profiles
---

# Configure MCP hosts and profiles

Connect an MCP host to `@wyrd-company/t3code-mcp` using a saved `t3c` profile, direct connection flags, or a local build from source.

## Prerequisites

- Node >=22.16 on `PATH`.
- A T3 Code server profile paired with `t3c auth pair` (or a direct server URL and credential). Pair with `--renewable` on a compatible server so `t3code-mcp` automatically renews eligible tokens when it authenticates.

## Configure an MCP host

Use `npx` to launch the published npm package without a global install, or install the binary globally with `npm install -g @wyrd-company/t3code-mcp` and replace `npx -y @wyrd-company/t3code-mcp` with `t3code-mcp`.

Download the [sample MCP server configuration](examples/mcp-config.json) or copy the snippet below, replacing `<profile-name>` with your saved `t3c` profile name:

```json
{
  "mcpServers": {
    "t3mcp": {
      "command": "npx",
      "args": ["-y", "@wyrd-company/t3code-mcp", "--profile", "<profile-name>"]
    }
  }
}
```

Merge the configuration from the install selector (or the snippet above) into your host's MCP configuration file. Codex uses TOML (`[mcp_servers.t3mcp]`), OpenCode uses a `"type": "local"` command array under `"mcp"`, and the other hosts use JSON under `"mcpServers"`:

| Host           | Configuration file                                                              |
| -------------- | ------------------------------------------------------------------------------- |
| Claude Code    | `.mcp.json` in the project                                                      |
| Claude Desktop | `claude_desktop_config.json` (Settings, Developer, Edit Config)                 |
| Codex          | `~/.codex/config.toml`                                                          |
| Cursor         | `.cursor/mcp.json` in the project, or `~/.cursor/mcp.json`                      |
| OpenCode       | `opencode.json` in the project                                                  |
| Pi             | `~/.pi/agent/mcp.json`, or `.pi/mcp.json` in the project                        |
| Antigravity    | `~/.gemini/config/mcp_config.json`, or `.agents/mcp_config.json` in the project |

## Choose how `t3code-mcp` selects a server

`t3code-mcp` supports three connection modes:

- **Named profile (recommended):** Pass `--profile <profile-name>`. This selects that exact saved `t3c` profile and ignores `T3_SERVER_URL` and `T3_TOKEN`. `--profile` cannot be combined with `--server` or `--credentials`.
- **Direct overrides:** Pass `--server <url>` and optionally `--credentials <file>`, or omit flags to resolve `T3_SERVER_URL`, `T3_TOKEN`, and the current `t3c` profile in the same precedence order as `t3c`.
- **Default `serve` subcommand:** `t3code-mcp` and `t3code-mcp serve` both start the stdio MCP server.

Stdout is reserved for the MCP JSON-RPC protocol. Invalid flags or conflicting options exit `2` with a diagnostic message on stderr.

## Build and run from source

From a repository checkout, install dependencies and build the packages:

```sh
task install
task build
```

Point your MCP host at `node` with the absolute path to `packages/t3code-mcp/dist/cli.js`:

```json
{
  "mcpServers": {
    "t3mcp": {
      "command": "node",
      "args": ["<repo-path>/packages/t3code-mcp/dist/cli.js", "--profile", "<profile-name>"]
    }
  }
}
```

Replace `<repo-path>` with the absolute checkout path and `<profile-name>` with your saved profile name.

## Verify the executable

Confirm the binary starts and prints all registered tool names without opening a server connection:

```sh
t3code-mcp tools
t3code-mcp --version
```

`t3code-mcp tools` prints a JSON object `{ "tools": [...] }` listing all 31 companion tool names, and `t3code-mcp --version` prints the package version. See [Tool reference](tools.md) for each tool's inputs and effects.
