---
product: t3mcp
title: How t3mcp complements stock T3 Code MCP
order: 4
relationships:
  references:
    - mcp
    - automation-capabilities
    - profiles
---

# How t3mcp complements stock T3 Code MCP

`@wyrd-company/t3code-mcp` is a stdio MCP server that runs alongside the built-in MCP server in stock T3 Code 0.1.18 (orchestration protocol 2). Rather than duplicating stock tools, it exposes operational inspection, webhook diagnostics, execution-only schedule configuration, queue recovery, terminal reads, and host diagnostics through the same saved profiles used by `t3c`.

## Boundary with stock T3 Code MCP

Use stock T3 Code MCP for ordinary agent workflows:

- Creating, editing triggers/prompts/titles/enablement, and manually running scheduled tasks (`schedule_task`)
- Launching threads, global cross-thread search, answering questions, and model discovery
- Requesting native Stop (`t3_thread_interrupt` with `stop: true`), and editing, cancelling, reordering, or promoting queued messages

Use `t3mcp` for companion operational tasks:

- Reading direct webhook addresses without T3 Connect, inspecting webhook deliveries, rotating webhook tokens, and updating scheduled task execution settings (`configure_scheduled_task`)
- Reading structured thread run/queue/background state (`thread_status`), pending approvals for human review (`thread_approvals`), token/cost ownership (`thread_usage`), checkpoint diffs (`thread_diff`), within-thread search (`thread_search_content`), thread families, worktree owners, and thread tags
- Releasing held queues (`thread_queue_resume`), starting a selected queued message (`thread_queue_start`), and force-stopping an agent that ignored native Stop (`thread_force_stop`)
- Reading thread terminals and plain-text terminal output, server traces, descendant processes, host resources, resource history, storage cleanup reports, and local server listeners
- Reading live provider limits (`provider_status`) and historical usage buckets (`usage_summary`)

`t3mcp` intentionally includes no tool for answering approval requests; human review stays in T3 Code or explicit CLI workflows.

## Direct route on shared servers

`t3mcp` uses the direct route: pair its profile with the server's own address. If people share the server through [t3c-proxy](https://github.com/wyrd-company/t3code-proxy), do not pair `t3mcp` with a person's hostname, because a proxy hostname attributes messages to one person.

## Connection lifecycle and error contract

The stdio server does not open a network connection at startup; it connects lazily on the first tool call and reuses the shared client until the MCP connection closes. Protocol cancellation propagates to the underlying library operation, and the server adds no artificial per-tool timeout.

Every tool returns matching `structuredContent` JSON and plain JSON text. Failures set `isError: true` and return a stable error code and fixed message text rather than raw stack traces or credentials.

## Permissions and scopes

The paired session's granted scopes control every tool call; `t3mcp` never grants additional permissions:

| Scope                   | Required by                                                                                                                                                                                                                                                                                     |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `orchestration:read`    | `scheduled_task_configuration`, `agent_tools`, `thread_status`, `thread_approvals`, `thread_usage`, `thread_diff`, `thread_search_content`, `thread_family`, `worktree_threads`, `tagged_threads`, `provider_status`, `server_host_resources`, `server_storage_cleanup_report`, `local_servers` |
| `orchestration:operate` | `scheduled_task_endpoint`, `scheduled_task_deliveries`, `scheduled_task_delivery`, `rotate_scheduled_task_webhook`, `configure_scheduled_task`, `thread_move_workspace`, `thread_queue_resume`, `thread_queue_start`, `thread_force_stop`, `thread_tag` (also needs `orchestration:read`)       |
| `diagnostics:read`      | `usage_summary`, `server_traces`, `server_processes`, `server_resource_history`                                                                                                                                                                                                                 |
| `terminal:read`         | `thread_terminals`, `terminal_output`                                                                                                                                                                                                                                                           |
| `terminal:operate`      | `stop_local_server`                                                                                                                                                                                                                                                                             |

The server withholds webhook endpoints from credentials lacking `orchestration:operate`, and webhook signing secrets remain write-only.

## Safety and concurrency notes

- **Untrusted text:** Webhook delivery bodies, headers, and rendered prompts, terminal output, process names/labels, failure causes, and diagnostic log lines come from external requests or other programs. `t3mcp` strips terminal escape sequences and clips diagnostic strings to 500 characters; treat all such fields as untrusted data.
- **Read-then-write updates:** `configure_scheduled_task` reads the existing task and writes the merged execution patch, so concurrent edits can overwrite each other.
- **Best-effort listener ownership:** `stop_local_server` verifies ownership from its fresh host scan before signaling and refuses listeners owned by a thread terminal (`terminal_owned`), another thread (`not_owned`), or the T3 Code server's process group (`shared_group`), while noting that a PID reused between scans is a best-effort check.
- **Direct URL reachability:** A direct webhook URL works without T3 Connect, but it is only reachable from networks that can reach the selected server.
- **Usage provenance:** Missing token or cost values stay `null` or absent rather than zero, and session counts can overlap across time buckets and must not be summed across buckets.

## Next steps

- Follow [Getting started](getting-started.md) to set up `t3mcp` and run your first tool call.
- Read [Configure MCP hosts and profiles](configure-hosts.md) for host configuration files and profile selection.
- Browse the generated [Tool reference](tools.md) for every tool's exact inputs and effects.
