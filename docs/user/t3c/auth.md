---
product: t3c
title: Auth and profiles
order: 2
relationships:
  references:
    - command-line
    - profiles
---

# Connect and manage server profiles

Pair named T3 Code servers, enable renewable sessions, inspect or switch profiles, store credentials in OpenBao or Vault, and configure per-profile defaults for `t3c requests watch`. See [Profiles and credentials](profiles-and-credentials.md) for how config roots, precedence, and origin normalization work.

![t3c pairs a profile over stdin, probes profile status, and validates and shows configuration](assets/auth-profiles.gif)

The recording above pairs a profile named `sample` over stdin, runs `t3c auth status` to verify reachability and scopes, and runs `t3c config validate` and `t3c config show` against an isolated T3 Code server.

## Pair a server with a link or token

On the target server, create a pairing link with upstream `t3 pair` or `t3 auth pairing create`. Pair `t3c` with either link form, replacing `<server-url>` and `<pairing-token>` with your server's link:

```sh
t3c auth pair 'https://server.example/pair#token=<pairing-token>' --name sample
t3c auth pair 'https://other.example/?token=<pairing-token>' --name secondary
```

Without `--name`, the profile name defaults to the server host (including its port). The first successful pair becomes `current`; later pairs preserve `current`. `t3c` validates every credential against the server before saving the profile.

For automation, supply `--server` and one token source instead of a pairing link (a pairing link and a split token source cannot be combined):

```sh
t3c auth pair --server https://server.example --pairing-token '<pairing-token>' --name sample
printf '%s\n' "$PAIRING_TOKEN" | t3c auth pair --server https://server.example --pairing-token-stdin --name sample
printf '%s\n' "$SESSION_TOKEN" | t3c auth pair --server https://server.example --token-stdin --name sample
```

`--token-stdin` imports an already-issued session token from `t3 auth session issue --ttl 30d --token-only`. Stdin flags consume piped input without an interactive prompt, keeping tokens out of process argument lists.

## Keep a pairing session active

On a server that supports renewable pairing, create a link with `t3 pair` or `t3 auth pairing create` and pass `--renewable`:

```sh
t3c auth pair 'https://server.example/pair#token=<pairing-token>' --name sample --renewable
```

Use the default `t3c auth pair` (without `--renewable`) for the startup link printed by `t3 serve` and other non-renewable links. Passing `--renewable` with a startup link issues a one-hour session with no renewal; because pairing codes are opaque, you choose the mode before exchange.

For renewable sessions, `t3c` saves the DPoP proof key alongside the token in the configured credential store. Authenticated commands, including `t3c auth status`, automatically renew the one-hour access token before or after expiry and extend the server's session window by 30 days.

If a session goes 30 days without renewal or is revoked on the server, run `t3c auth pair --renewable` with a fresh link and the same profile name. To upgrade an existing bearer profile on a compatible server, pair again with `--renewable`. Credentials passed through `--credentials` or `T3_TOKEN` are used as supplied without renewal.

## Inspect, switch, and remove profiles

```sh
t3c auth status
t3c auth status --json
t3c auth switch secondary
t3c auth logout sample
t3c auth logout
```

`t3c auth status` probes every saved profile (including multiple names sharing one server URL) and reports the current marker, server URL and label, granted scopes, expiry, reachability, and authentication state. One failing profile does not hide other results. It also probes the effective connection and reports its server and credential sources (`flag`, `environment`, `profile`, or `none`).

When a flag or environment override is active, the effective probe determines the exit code; otherwise `current` determines it (no `current` profile exits `0`). Unreachable servers exit `8`, rejected or expired credentials exit `9`, local storage failures exit `1`, unknown names passed to `switch` or `logout` exit `2`, and missing exact profile lookups exit `10`.

`t3c auth logout` removes the saved credential from the active credential store and deletes the profile from `config.json`. Removing the current profile clears `current` without selecting another profile. The upstream T3 Code session remains active on the server until it expires or is revoked.

See [Profiles and credentials](profiles-and-credentials.md#configuration-directory-and-files) for environment variable precedence and blank-value fallback rules.

## Store credentials in OpenBao or Vault

Add a `config.yml` alongside `config.json` in your configuration directory, or point `--config` at a YAML file. Use a KV v2 mount and a path prefix dedicated to this profile registry.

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

For a local OpenBao or Vault agent that handles its own authentication over a Unix socket, set `auth.mode` to `none`:

```yaml
credential-store: vault
vault:
  address: unix:///run/openbao/agent.sock
  path: t3c/team-a
  auth:
    mode: none
```

For HTTPS with a private CA, set `vault.ca-file` to a PEM bundle. Restrict permissions on token files and agent sockets, and configure auto-auth or token rotation outside `t3c`. See [Credential settings](credential-settings.md) for every flag, environment variable, alias (`BAO_*`, `VAULT_*`), and precedence rule.

Grant the Vault token or agent these capabilities, adjusting the mount and prefix to match your configuration:

```hcl
path "secret/data/t3c/team-a/*" {
  capabilities = ["create", "read", "update"]
}
path "secret/metadata/t3c/team-a/*" {
  capabilities = ["delete"]
}
```

Use a mount and prefix without mandatory check-and-set so initial registration can write complete records. Renewal writes include the saved KV v2 version to prevent overwriting concurrent updates, and `t3c auth logout` deletes the profile's KV v2 metadata and all versions without affecting other profiles.

Verify your settings before pairing:

```sh
t3c config validate
t3c config show
```

Both commands check settings without reading token files or contacting Vault (`show` redacts literal tokens). Next, pair with `t3c auth pair` and confirm with `t3c auth status`.

To migrate an existing file-backed profile registry to Vault:

- To keep saved profile names, URLs, and `requestWatch` defaults, switch to `credential-store: vault`, re-pair each profile into Vault, and delete the old files under `credentials/`.
- To clear old file-backed credentials with `t3c auth logout`, run `logout` before switching to Vault (note that `logout` also removes the profile entry and its defaults).

A Vault storage failure exits `1` and reports the failing operation while leaving the configured backend active. If a write fails after consuming a single-use pairing token, retry with a fresh token.

## Set request watch defaults

Edit `config.json` in your configuration directory and add a `requestWatch` object inside `servers.<name>` next to `url`:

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

Every key inside `requestWatch` is optional:

- `projectIds`, `excludeThreadIds`, and `excludeTags`: arrays of nonempty strings. Tags are single lines of up to 64 characters after trimming and match case-sensitively.
- `kind`: `approval` or `user-input`.

`t3c requests watch` loads defaults from the selected server profile. Passing `--project`, `--kind`, `--exclude-thread`, or `--exclude-tag` replaces that default with all occurrences of the flag. Pass `--ignore-defaults` to use only command-line flags. Hook options (`--exec`, `--exec-concurrency`, `--exec-timeout`) are always supplied on the command line.

Re-pairing or switching profiles preserves `requestWatch` defaults. A malformed `requestWatch` entry causes `t3c requests watch` to name the profile and exit `2`. See [the `t3c requests watch` command reference](commands.md#t3c-requests-watch) for all watcher options.
