---
product: t3c
title: Check provider limits and historical usage
order: 12
relationships:
  references:
    - command-line
    - docs/specifications/command-line.cli.json
    - automation-capabilities
    - profiles
---

# Check provider limits and historical usage

Inspect live provider authentication, availability, and quota limits with `t3c provider status`, and query historical token and cost buckets with `t3c usage summary`. See the [Command-line reference](commands.md#t3c-provider-status) for all flags and exit codes.

![t3c lists provider status, inspects one provider instance, and queries a historical usage summary](assets/providers-and-usage.gif)

The recording above runs `t3c provider status`, inspects a single provider instance with `--json`, and queries daily historical usage with `t3c usage summary` against an isolated T3 Code server.

## Prerequisites

- A paired server [profile](auth.md) with `orchestration:read` for `provider status` and `diagnostics:read` for `usage summary`.

## Check live provider status and refresh limits

List every provider instance on the selected server, or filter by an exact instance ID (unknown instance IDs exit `10`):

```sh
t3c provider status
t3c provider status <exact-instance-id> --json
```

To bypass the server's quota-read throttle and request a limits-only sample for one provider before reading status, pass `--fresh` with an exact instance ID:

```sh
t3c provider status <exact-instance-id> --fresh --json
```

Some providers publish quota updates asynchronously; run `t3c provider status <exact-instance-id>` again to read background updates. Text output prints `usage access required` (JSON `usageLimits.needsUsageAccess`) when operator consent is required in T3 Code. Fresh sampling never modifies model catalogs, secrets, or sign-in state.

## Query daily or hourly historical usage

Use `t3c usage summary` for a selected paired server, non-UTC windows or control over scan freshness. On the T3 Code server host, stock `t3 usage tokens` and `t3 usage cost` return UTC day-range JSON, and `t3 usage limits` returns cached subscription windows.

Provide inclusive calendar dates (`--since-day`, `--until-day`) and an IANA `--time-zone`:

```sh
t3c usage summary --since-day 2026-01-01 --until-day 2026-01-02 \
  --time-zone Etc/UTC --json
```

For hourly buckets, add `--resolution hour` together with `--since-time` and `--until-time` ISO instants spanning more than zero and at most 24 hours:

```sh
t3c usage summary --since-day 2026-01-01 --until-day 2026-01-02 \
  --time-zone Etc/UTC --resolution hour \
  --since-time 2026-01-01T08:00:00Z --until-time 2026-01-02T08:00:00Z --await-refresh
```

## Control scan freshness and conditional caching

Choose the freshness flag that matches your polling loop:

- **Wait for slow sources:** Pass `--await-refresh` and omit `--max-stale-ms`.
- **Reuse a recent completed scan:** Pass `--max-stale-ms <milliseconds>` (nonnegative integer; `0` uses the normal read path).
- **Low-latency budget polls:** Pass `--provisional` to read the last available scan while sources refresh in the background (check each source's `refreshing` marker before acting). `--provisional` cannot be combined with `--await-refresh`, and ignores `--max-stale-ms`.
- **Skip unchanged buckets:** Save `data.revision` from a prior `--json` response and pass `--if-revision <revision>` on the same query. A match returns `notModified: true` with empty `buckets` (text prints `buckets unchanged`) plus current metadata, so you keep your cached buckets until the revision changes.

JSON preserves cost-source provenance, source diagnostics, pricing, scan metadata, and `accessRequests` (providers awaiting transcript-read consent in T3 Code). Reasoning tokens are included in output tokens.
