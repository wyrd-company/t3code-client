---
product: t3c
title: Auth and profiles
order: 2
relationships:
  references:
    - command-line
    - profiles
---

# Connect to servers

Create a pairing link in the target server with upstream `t3 pair` or
`t3 auth pairing create`. Pair the CLI with either link form:

```bash
t3c auth pair 'https://server.example/pair#token=PAIRING_TOKEN' --name sample
t3c auth pair 'https://other.example/?token=PAIRING_TOKEN' --name secondary
```

Without `--name`, the profile name is the server host, including its port.
The first successful pair becomes current. Later pairs preserve current.
Pairing validates the credential before registering the profile.

For automation, supply an explicit server and one token source:

```bash
t3c auth pair --server https://server.example --pairing-token PAIRING_TOKEN --name sample
printf '%s\n' "$PAIRING_TOKEN" | t3c auth pair --server https://server.example --pairing-token-stdin --name sample
printf '%s\n' "$SESSION_TOKEN" | t3c auth pair --server https://server.example --token-stdin --name sample
```

`--token-stdin` imports an already issued session token. Issue it upstream with
`t3 auth session issue --ttl 30d --token-only`. The CLI does not issue tokens
or perform browser OAuth. Stdin flags consume piped input and require no
interactive prompt. A pairing link and a split token source cannot be combined.

### Keep a pairing session active

On a server that supports renewable pairing, such as T3 Code 0.1.13, create a
link with `t3 pair` or `t3 auth pairing create` and pair with `--renewable`.

```bash
t3c auth pair 'https://server.example/pair#token=PAIRING_TOKEN' --name sample --renewable
```

Use the default `t3c auth pair` for the startup link printed by `t3 serve` and
other links that cannot renew. On T3 Code 0.1.13, the startup link gives a
30-day bearer session by default. If you pass `--renewable` with that link,
the server issues a one-hour session with no renewal. Both links contain
opaque pairing codes, so t3c relies on you to select the mode before exchange.

For renewable sessions, t3c saves the proof key with the token in the
configured credential store. Commands that authenticate
with that profile, including `t3c auth status`, renew the one-hour access
token when it is about to expire or has already expired. Each renewal saves
the replacement token for future commands and extends the server's session
window by 30 days.

If the session goes 30 days without renewal or the server revokes it, run
`t3c auth pair --renewable` with a fresh link and the same profile name.
Existing bearer profiles and imported tokens keep their original expiry.
Pair again with `--renewable` to enable renewal for an existing profile on a
compatible server. Credentials supplied
through `--credentials` or `T3_TOKEN` are used as supplied.

Inspect and select profiles:

```bash
t3c auth status
t3c auth status --json
t3c auth switch secondary
t3c auth logout sample
t3c auth logout
```

Status probes every exact profile name, including names that share one server
URL. It reports the current marker, server URL and label, scopes, expiry,
reachability and authentication. One failed profile does not hide other results.
It also probes the effective connection and reports its server and credential
sources. With a flag or environment override, that effective probe determines
the exit code. Otherwise current determines it; no current exits successfully.

The public environment descriptor supplies label and reachability. Session
state supplies authentication, scopes and expiry. A reported past expiry is
`expired`; upstream rejection without expiry is `auth_invalid`. An unreachable
server exits 8; rejected or expired credentials exit 9; local storage failures
exit 1. Unknown switch/logout names exit 2. Exact library named lookup failures
retain `not_found` and exit 10.

Server selection uses `--server`, then `T3_SERVER_URL`, then current.
Credentials use `--credentials`, then `T3_TOKEN`, then that profile's saved
credential. `T3_TOKEN` alone uses the current server. Overrides are not saved.
Blank environment inputs fall through as defined in the
[library configuration contract](https://github.com/wyrd-company/t3code-client/blob/main/docs/profiles.md#configuration).

Config and credentials are separate. The config root uses `T3C_CONFIG_HOME`,
then `$XDG_CONFIG_HOME/t3c`, then `~/.config/t3c`. The default store keeps a separate 0600 credential file
for each profile. Logout clears the credential from the selected store and
removes the local profile. The upstream T3 Code session remains valid until
it expires or is revoked on the server. Removing the current profile clears
the current selection.

## Store credentials in OpenBao or Vault

Add a `config.yml` alongside the profile registry, or point `--config` at a
settings file. Use a KV v2 mount and a path prefix dedicated to this profile
registry. The Vault record holds the session token, metadata and any
proof-bound private key.

```yaml
credential-store: vault
vault:
  address: https://vault.example.com
  mount: secret
  path: t3c/team-a
  auth:
    mode: token
    token:
      file: /run/credentials/vault-token
```

For a local agent that supplies its own authentication, use its socket and
set the authentication mode to `none`.

```yaml
credential-store: vault
vault:
  address: unix:///run/openbao/agent.sock
  path: t3c/team-a
  auth:
    mode: none
```

For HTTPS with a private CA, set `vault.ca-file` to a PEM bundle.
A token file can come from an agent's token sink or an unattended service's
credential mount. t3c reads the file when it needs to contact Vault. Restrict
file and socket access to the intended client. Configure auto-auth or token
rotation outside t3c. The [credential settings reference](https://wyrd.foo/docs/t3c/credential-settings)
lists flags, environment variables and precedence.

Grant the token or agent these capabilities, adjusting the mount and path to
match the settings.

```hcl
path "secret/data/t3c/team-a/*" {
  capabilities = ["create", "read", "update"]
}
path "secret/metadata/t3c/team-a/*" {
  capabilities = ["delete"]
}
```

Registration writes complete records without a check-and-set version. Use a
mount and prefix without mandatory check-and-set. Renewal uses the saved KV
version to avoid replacing a concurrently updated token. Vault logout deletes the
selected profile's KV v2 metadata and all its stored versions. Other profile
records and the upstream T3 Code session are unaffected.

Run `t3c config validate` and `t3c config show` to check the settings before
pairing. Then run `t3c auth pair` as above and `t3c auth status` to verify the
credential works from a new invocation.

To switch an existing profile registry to Vault, choose the backend and pair
or import credentials again. The local registry contains profile names, URLs
and defaults. Each of those profiles needs a credential in the selected store.
To clear an old file-backed profile with `auth logout`, do so before switching
to Vault. Logout also removes the profile and its defaults. To retain those
defaults, switch stores and re-pair first, then remove the old credential file.

A Vault storage failure exits 1 and reports the failing operation. The
configured backend remains in use. A failed write can consume a single-use
pairing token, in which case retry with a fresh one.

## Set request watch defaults

Edit `config.json` in the config directory. For each server you want to filter,
add `requestWatch` inside its `servers.<name>` entry, next to `url`.

```json
{
  "servers": {
    "sample": {
      "url": "https://server.example",
      "requestWatch": {
        "projectIds": ["project-1"],
        "kind": "approval",
        "excludeThreadIds": ["thread-reviewer"],
        "excludeTags": ["reviewer"]
      }
    }
  },
  "current": "sample"
}
```

Each filter is optional. `projectIds`, `excludeThreadIds`, and `excludeTags`
are arrays of nonempty strings. Tags are single lines of up to 64 characters
after trimming. `kind` is either `approval` or `user-input`.

`t3c requests watch` uses the selected server profile's defaults. When you
supply `--project`, `--kind`, `--exclude-thread`, or `--exclude-tag`, all
occurrences of that flag replace its matching default. For example,
`t3c requests watch --kind user-input` watches questions with the saved
project and exclusions. Use `--ignore-defaults` to use only CLI filters.
Set any hook with `--exec` on the command line.

Re-pairing or switching profiles preserves the defaults. A malformed
`requestWatch` entry makes the watch command name the profile and exit 2.
