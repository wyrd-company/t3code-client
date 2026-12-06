---
t3code-cli: major
---

On stock T3 Code 0.1.14, approve provider usage access in T3 Code to keep that provider’s local usage in reports. In JSON, check `accessRequests` from `t3c usage summary` and `usageLimits.needsUsageAccess` from `t3c provider status` before acting on totals or limits. If you parse the text output, handle the added `usage … access required` rows.
