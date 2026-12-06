---
t3code-lib: major
---

On stock T3 Code 0.1.14, `client.shell.worktreeThreadIds` and `orchestration.getWorktreeThreadIds` include archived threads. Inspect the returned threads if you need active owners only. Diagnostics `command` fields contain a process name or provider label. Replace argument-based matching with `pid` and `startTimeMs` in process lists or `identity` in telemetry history. For historical usage and limits, get the operator’s consent when `accessRequests` or `needsUsageAccess` is present. Set the provider instance’s `usageAccess` to `"allowed"` or `"denied"` according to that decision. Without consent, usage can be incomplete.
