---
t3c-docs: patch
t3code-lib: minor
---

Target stock T3 Code 0.1.18. Library callers can retain the event-log ID with saved shell and thread cursors. Pass `resumeRunId` for a workspace move that resumes a run, or send a new message after the workspace update returns. Correct empty webhook filter path segments before writing; older stored filters stay readable. Read MCP gateway availability from `mcpGateway.servers`, use the new sparse-settings defaults digest, and handle the additional provider sign-in and config stream variants.
