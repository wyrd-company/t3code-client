---
t3code-mcp: major
t3mcp-docs: patch
---

Remove the companion `thread_stop` tool. Give callers access to native T3 Code MCP and use its `t3_thread_interrupt` with the same `threadId` and `stop: true`. Then call companion `thread_status` on the same environment to inspect the later run, queue and background-work state. Stock caller limits apply. Companion `thread_force_stop` remains available when an agent ignores native Stop.
