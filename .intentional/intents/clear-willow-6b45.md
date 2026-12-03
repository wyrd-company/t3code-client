---
t3code-lib: minor
---

Enable automatic renewal for eligible proof-bound pairing sessions with `T3ClientOptions.renewPairingSessions`. Read the access token and proof key together through `AuthClient.requestCredential()`. Custom credential stores can implement `CredentialStore.saveRenewal()` to save a renewed token only when the original credential is still current.
