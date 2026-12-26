---
t3c-docs: patch
t3code-lib: major
---

Target stock T3 Code 0.1.18. The library removes the `threads.update` continuation form `continuation: { messageId, text }`. To send new text, wait for the workspace update to return and then send a new message. Use `resumeRunId` when moving a workspace and resuming an existing run. Pass `eventLogId` back with a saved `afterSequence`, and replace cached rows on a replacement snapshot even when its sequence is lower. Correct empty webhook filter path segments before writing. Older stored filters stay readable. Read MCP gateway availability from `mcpGateway.servers`, use the new sparse-settings defaults digest, and handle the additional provider sign-in and config stream variants.
