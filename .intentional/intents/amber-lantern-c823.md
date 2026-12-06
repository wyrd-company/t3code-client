---
t3code-lib: major
---

On stock T3 Code 0.1.14, call `server.checkSecretSource` with both `settings:write` and `providers:manage`. If the server refuses an existing pairing, issue one with both scopes. Stock 0.1.13 requires `settings:write`. On issue trackers that advertise `commentAudiences`, pass `audience: "public"` to `issues.comment` for customer-visible replies because the default is internal. For trackers that advertise extra credential fields, send them in the connect request. Omit unused fields and supply nonblank values of at most 512 characters.
