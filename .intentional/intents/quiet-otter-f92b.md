---
t3c-docs: patch
t3code-lib: major
---

Target stock T3 Code 0.1.18. `threads.update` no longer accepts `continuation: { messageId, text }`: move the workspace first, wait for the update, then send new text; this is no longer atomic. To interrupt and resume an existing run with the move, pass `continuation: { messageId, resumeRunId }`. For shell and thread replay, save the `eventLogId` supplied with the sequence and pass both back as `eventLogId` and `afterSequence`; replace cached rows on an authoritative replacement snapshot even if its sequence is lower. Correct empty webhook filter path segments before writing; older stored filters remain readable. Read effective MCP gateway availability from `mcpGateway.servers` instead of the legacy settings switch. Update any saved sparse-settings defaults digest. Handle `plaintextStorage` in provider sign-in interaction and response unions, `snapshotUnchanged` in config stream events, and `TelemetryLockedError` and `WrappedReadError` in exhaustive `RpcErrorRecord` switches. Path fields for workspace and repository locations now preserve surrounding whitespace rather than trimming it.
