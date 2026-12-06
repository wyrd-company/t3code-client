---
t3code-mcp: minor
---

Target stock T3 Code 0.1.14 over protocol 2. Use `thread_move_workspace` to move an idle thread on the selected server and `agent_tools` to inspect effective MCP server and skill switches for a project or thread. `usage_summary` accepts `maxStaleMs` to bound reuse of a completed scan. For a fresh read that waits on slow sources, set `awaitRefresh: true` and omit the age bound. `server_host_resources` can report nullable `diskFreeBytes` and `diskTotalBytes`.
