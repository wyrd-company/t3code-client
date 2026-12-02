---
product: t3c
title: Credential settings
order: 4
relationships:
  references: configuration
---

<!-- Generated from the credential configuration specification. -->

# Credential settings

t3c reads `config.yml` from `$T3C_CONFIG_HOME`, `$XDG_CONFIG_HOME/t3c` or
`~/.config/t3c` in that order, using the first applicable directory. A missing
default file is allowed. `--config` (or `-c`) selects an explicit file and
takes precedence over `T3C_CONFIG`. An explicit file must be readable.
The profile registry remains in `config.json` in the normal profile directory.

Settings apply in ascending precedence from defaults to the selected file,
environment variables, and flags. Each source is validated before merging.
Relative paths and `unix://` socket paths resolve against the directory of
their YAML file, or the working directory for environment variables and flags.
A leading `~/` expands to the user's home directory.

OpenBao and Vault aliases apply when `credential-store` selects `vault`.
Within the environment layer the `T3C_` variable wins, then the `BAO_` alias,
then the `VAULT_` alias. The `vault.auth` mapping is replaced as a unit.
In token mode supply exactly one of `file` and `value`. Supplying a token
source through the environment or flags implies token mode if mode is omitted.
In none mode omit `token`. An alias token is bound to its corresponding
alias address when present. Every other authentication mapping is bound to
the address in effect at its own configuration layer. Changing the effective
address requires authentication bound to the new address.

`t3c config validate` and `t3c config show` check the selected configuration
without reading token files, contacting Vault or loading profile credentials.
`show` redacts direct token values. Use `--json` for structured output.

| YAML setting             | Environment                                              | Flag                      | Values and defaults                                                                                              |
| ------------------------ | -------------------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `credential-store`       | `T3C_CREDENTIAL_STORE`                                   | `--credential-store`      | Where t3c keeps saved profile credentials. Values `file`, `vault`. Defaults to `file`.                           |
| `vault.address`          | `T3C_VAULT_ADDRESS`, `BAO_ADDR`, `VAULT_ADDR`            | `--vault-address`         | Vault HTTPS origin with an optional base path, or unix:// followed by a socket path.                             |
| `vault.mount`            | `T3C_VAULT_MOUNT`                                        | `--vault-mount`           | KV v2 mount, without API prefixes. Defaults to `secret`.                                                         |
| `vault.path`             | `T3C_VAULT_PATH`                                         | `--vault-path`            | KV path prefix dedicated to this set of profiles. Defaults to `t3c/profiles`.                                    |
| `vault.ca-file`          | `T3C_VAULT_CA_FILE`                                      | `--vault-ca-file`         | PEM CA bundle for HTTPS. Socket connections ignore it.                                                           |
| `vault.auth.mode`        | `T3C_VAULT_AUTH_MODE`                                    | `--vault-auth-mode`       | Send a Vault token or rely on authentication outside t3c, such as through a local agent. Values `token`, `none`. |
| `vault.auth.token.file`  | `T3C_VAULT_AUTH_TOKEN_FILE`                              | `--vault-auth-token-file` | Read the Vault token from this file, for example an agent token sink or a service credential mount.              |
| `vault.auth.token.value` | `T3C_VAULT_AUTH_TOKEN_VALUE`, `BAO_TOKEN`, `VAULT_TOKEN` | —                         | Literal Vault token. Use a token file or agent for unattended deployments.                                       |

Download the [credential configuration JSON Schema](assets/configuration.schema.v1.json).
