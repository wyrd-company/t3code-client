---
t3code-mcp: major
---

On stock T3 Code 0.1.14, replace argument-based matching in `server_processes` or `server_resource_history` with process identity. The `command` field carries a process name or provider label. Use `pid` and `startTimeMs` for process rows or `identity` for history. If you use `worktree_threads` as an active-owner check, inspect the returned threads for archive state. Check `accessRequests` before acting on `usage_summary` totals and have the operator approve usage access in T3 Code to include the affected provider.
