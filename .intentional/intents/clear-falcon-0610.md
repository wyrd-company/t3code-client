---
t3c-docs: patch
t3code-cli: patch
---

Correct empty webhook filter path segments in JSON passed to `t3c schedule create` or `t3c schedule update`: the input is now rejected before connecting. Existing stored filters remain readable.
