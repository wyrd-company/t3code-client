---
t3c-docs: patch
t3code-cli: minor
---

In schedule create and schedule update, set or clear gateScript through JSON input on servers advertising scheduledTaskGateScripts; schedule show displays it. A gate runs only before timed occurrences, not manual or webhook runs. Thread status reports background tasks waiting for user action.
