---
product: t3c
title: Sessions, scopes and errors
order: 42
relationships:
  references:
    - library
    - api
---

# Sessions, scopes and errors

Understand how `@wyrd-company/t3code-lib` loads shared profiles, binds sessions to DPoP keys, checks server scopes, and maps failures to `T3Error` subclasses.

## Shared profiles and credential stores

Use `ProfileManager` to load the same named servers and credentials that `t3c` and `t3code-mcp` use (see [Profiles and credentials](profiles-and-credentials.md) for directory locations, environment variable precedence, and origin normalization):

```ts
import { ProfileManager, T3Client } from "@wyrd-company/t3code-lib";

const profiles = new ProfileManager();
const connection = await profiles.resolve();
const client = T3Client.create(connection);
try {
  const projects = await client.projects.list();
  console.log(projects.map((project) => project.title));
} finally {
  await client.close();
}
```

Pass a `CredentialSource` to `ProfileManager` to supply a custom `CredentialStore` backend (the default calls `fileCredentialStore(path)`, and `vaultCredentialSource(options)` stores credentials in OpenBao or Vault KV v2). See [Profiles and credentials API](library-profiles.md) for the exact signatures and types.

## Proof-bound sessions

A session bound to a DPoP key is useless to someone who holds only its token. The credential store keeps the private key alongside the token, and every HTTP request and WebSocket upgrade carries a proof:

```ts
import { T3Client, fileCredentialStore, generateDpopKey } from "@wyrd-company/t3code-lib";

const client = T3Client.create({
  baseUrl,
  credentials: fileCredentialStore(credentialPath),
});
await client.auth.exchangePairingToken(pairingToken, { dpopKey: generateDpopKey() });
```

A program that starts the server in desktop mode exchanges the token derived from its bootstrap secret with `currentDesktopBootstrapToken(secret)`.

On a server advertising `sessionKeyPairing`, a proof-bound session can issue a pairing credential that only its own key can redeem. Keep the private DPoP key with its holder. Issuance requires `access:write` and every scope you intend to delegate; a bearer session receives `session_key_required`. Peer-link credentials use their own purpose, and stock MCP OAuth flows require an unbound approval code:

```ts
const dpopKey = await client.auth.currentDpopKey();
if (dpopKey && (await client.server.environment()).capabilities.sessionKeyPairing) {
  const { credential } = await client.auth.createPairingCredential({
    bindToSessionKey: true,
    scopes: ["orchestration:read"],
  });
  const sameAppClient = T3Client.create({ baseUrl });
  await sameAppClient.auth.exchangePairingToken(credential, { dpopKey });
}
```

See [Authentication API](library-authentication.md) for all auth control-plane methods.

## Scopes

The server grants granular permissions (`orchestration:read`, `orchestration:operate`, `filesystem:read`, `filesystem:write`, `source-control:write`, `terminal:read`, `terminal:operate`, `diagnostics:read`, `settings:write`, `providers:manage`, `access:write`, `environment:maintain`, and more) and reports them in `permissions`, while `scopes` carries the legacy vocabulary. `grantedScopes(state)` reads the grant from whichever field is present.

The client checks registered RPC scopes locally when it knows the session's grant and rejects missing scopes with `T3AuthError` (`code: "insufficient_scope"`). See [Guests and webhooks](guide-remote-access.md#guests-and-webhooks), [Settings](guide-server-calls.md#settings), and [Voice](guide-server-calls.md#voice) for operations requiring additional scopes.

## Errors

Every failure thrown by the library is a `T3Error` subclass with a stable `code` (see [Errors API](library-errors.md)):

| Class                 | `code`                               | When                                                               |
| --------------------- | ------------------------------------ | ------------------------------------------------------------------ |
| `T3AuthError`         | `auth_invalid`, `insufficient_scope` | HTTP 401 or 403, or a local scope check before sending             |
| `T3NotFoundError`     | `not_found`                          | HTTP 404 or missing named profile lookup                           |
| `T3HttpError`         | `http`                               | Any other non-2xx HTTP response                                    |
| `T3RpcError`          | `rpc_failed`                         | Server answered an RPC with a tagged error (`error.is(...)`)       |
| `T3RpcDefectError`    | `rpc_defect`                         | Server failed internally while handling an RPC                     |
| `T3StorageError`      | `storage`                            | Profile config or credential backend I/O error                     |
| `T3ConnectionError`   | `connection`                         | Socket open failed, closed, ping timeout, or protocol mismatch     |
| `T3DecodeError`       | `decode`                             | Server payload or stored credential did not match its schema       |
| `T3PreconditionError` | `precondition`                       | Invalid caller input or profile precondition caught before sending |
| `T3InterruptedError`  | `interrupted`                        | Call or stream was cancelled via `AbortSignal`                     |

`T3HttpError.retryAfter` holds the raw `Retry-After` header (seconds string or HTTP date) when the server sends one (for example with HTTP 503 during server startup or HTTP 429 on rate-limited workflow hooks), and `undefined` otherwise.
