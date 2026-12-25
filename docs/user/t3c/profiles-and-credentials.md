---
product: t3c
title: Profiles and credentials
order: 10
relationships:
  references:
    - profiles
    - configuration
---

# Profiles and credentials

`t3c`, `t3code-mcp`, and `@wyrd-company/t3code-lib` share one profile registry and credential resolution model through `ProfileManager`. Keeping server metadata and secret credentials separate lets automation inspect profiles without exposing tokens and lets you switch between file-backed storage and OpenBao or Vault without rewriting scripts.

## Configuration directory and files

The profile directory resolves in this order:

1. `T3C_CONFIG_HOME` when set to a nonblank path.
2. `$XDG_CONFIG_HOME/t3c` when `XDG_CONFIG_HOME` is set to an absolute, nonblank path.
3. `~/.config/t3c`.

In the library, passing `configDir` to `new ProfileManager({ configDir })` overrides all environment locations.

Empty or whitespace-only values for `T3C_CONFIG_HOME`, `XDG_CONFIG_HOME`, `T3_SERVER_URL`, and `T3_TOKEN` are treated as unset and fall through to the next source. Nonblank environment values are preserved as supplied. Explicit command-line flags never fall back to environment variables; a blank flag fails as a usage error.

Inside the configuration directory:

- `config.json` stores named servers (`servers.<name>.url`), optional per-server `requestWatch` filter defaults, and the `current` profile name. It contains no credentials and is written atomically with mode `0644`.
- `credentials/` holds one mode `0600` JSON file per profile when using the default file credential store.
- `config.yml` selects optional credential-store settings such as OpenBao or Vault KV v2. See [Credential settings](credential-settings.md) for every setting, environment alias, and flag.

## Server and credential precedence

Every invocation resolves the server URL and credentials independently:

- **Server URL:** `--server`, then `T3_SERVER_URL`, then the `current` profile in `config.json`.
- **Credentials:** `--credentials <file>`, then `T3_TOKEN`, then the selected profile's credential store.

Supplying `T3_TOKEN` without a server override uses the `current` profile's server URL. Overrides apply only to the current invocation and never modify saved profiles or stored credentials.

Server URLs are normalized to their HTTP or HTTPS origin before storage and matching: lowercase scheme and host, no default port (`:80` or `:443`), no trailing slash, no path, query, fragment, or user information. An explicit server URL matches the first saved profile with the same normalized origin. An unmatched server URL uses an empty in-memory credential store unless credentials are overridden; it never inherits credentials from another server.

## Renewable sessions and locking

When you pair with `--renewable` against a server that supports renewable pairing, the credential store saves both the access token and its DPoP proof key. Subsequent commands renew the short-lived access token automatically before or after expiry and save the replacement record.

Named credential writes, renewal saves, and logout share a lock under the profile configuration directory. A renewal replaces the stored credential only when the store still holds the record used to request it; the Vault backend also checks the saved KV v2 version to avoid overwriting a concurrent update.

Logout removes the credential from the selected store and deletes the profile from `config.json`. Removing the current profile clears `current` without selecting another profile. Logout does not revoke the session on the T3 Code server.

## Errors and redaction

Missing `config.json` means no profiles are configured. Malformed JSON, an invalid config shape, an invalid URL, or a `current` name absent from `servers` raises `T3PreconditionError` (`code: "precondition"`, CLI exit `2`). Missing credential files load as empty credentials, whereas malformed credential JSON raises `T3DecodeError` (`code: "decode"`, CLI exit `1`) without printing token contents. File system and Vault backend I/O failures raise `T3StorageError` (`code: "storage"`, CLI exit `1`).

## Profile defaults for request watch

Each server entry in `config.json` can include a `requestWatch` object with optional `projectIds`, `kind` (`approval` or `user-input`), `excludeThreadIds`, and `excludeTags` keys. `t3c requests watch` loads defaults from the current profile or the profile matching `--server` / `T3_SERVER_URL`. Passing any corresponding flag replaces that default with all occurrences of the flag; passing `--ignore-defaults` ignores all saved filters. See [Auth and profiles](auth.md#set-request-watch-defaults) for an example configuration.

## Library profile seam

Library consumers can supply any custom `CredentialStore` through the `CredentialSource` callback on `ProfileManager`. The default source uses `fileCredentialStore(path)`, and `vaultCredentialSource(options)` connects to OpenBao or Vault KV v2. See [Profiles and credentials API](library-profiles.md) for the exact TypeScript signatures and types.
