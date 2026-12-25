---
relationships:
  references: [library, command-line, mcp, testing, releasing]
---

# t3code-client

<img src="docs/user/t3c/assets/logo.svg" width="72" alt="t3c command prompt icon"> <img src="docs/user/t3mcp/assets/logo.svg" width="72" alt="t3mcp icon">

![t3c pairs a profile, starts and waits for a thread, and lists projects](docs/user/t3c/assets/demo.gif)

A pnpm workspace for stock T3 Code 0.1.17, orchestration protocol 2.

- [`@wyrd-company/t3code-lib`](packages/t3code-lib/README.md): TypeScript library
  with HTTP, WebSocket RPC, thread/run facades and auth control plane.
- [`@wyrd-company/t3code-cli`](packages/t3code-cli/README.md): `t3c` for conversations,
  named server profiles, thread inspection and automation.
- [`@wyrd-company/t3code-mcp`](packages/t3code-mcp/README.md): complementary stdio
  tools for scheduler endpoints, webhook diagnostics, inspection and usage.

The release units have independent versions.
Node >=22.16 and pnpm 12 are required. The root package is private.

`t3c thread find --provider <instanceId> --session <nativeSessionId>` resolves a
provider's native session to a T3 Code thread id or `null`, including archived
threads.

Schedule commands expose execution configuration, webhook endpoint URLs and
delivery diagnostics. Native Stop, queue resume and selected-message start are
available in the CLI and complementary MCP server.
`thread status|requests|usage|diff|search` provides
structured inspection. `provider status` reports availability and limits;
`usage summary` reads historical usage with explicit dates and time zone.

```bash
task install
task build
task test
task check
# Run one package directly:
task lib:check
task cli:check
task mcp:check
```

User documentation: [getting started](docs/user/t3c/getting-started.md),
[auth and profiles](docs/user/t3c/auth.md),
[profiles and credentials](docs/user/t3c/profiles-and-credentials.md),
[command-line reference](docs/user/t3c/commands.md),
[credential settings](docs/user/t3c/credential-settings.md),
[schedules, providers and usage](docs/user/t3c/automation.md),
[output and exits](docs/user/t3c/policy.md),
[Dagu](docs/user/t3c/dagu.md),
[MCP setup](docs/user/t3mcp/getting-started.md),
[MCP tools](docs/user/t3mcp/tools.md),
[library quick start](docs/user/t3c/guide-quick-start.md),
[library API](docs/user/t3c/library-reference.md).

`task docs` generates the CLI reference, credential configuration reference, library API reference, and MCP tool reference under `docs/user/`.
The public guides belong to `t3c` and `t3mcp` in their own `docs/user/` folders, grouped by audience (`Users`, `Developers`) and kind (`Tutorials`, `How-to guides`, `Explanation`, `References`).
`task demo` records real commands with a fresh pinned server home and
`gpt-6-luna`, writing `docs/user/t3c/assets/demo.gif`.

Root verbs run the workspace. Package Taskfiles supply the same verbs:
`install`, `build`, `fmt`, `lint`, `typecheck`, `test`, `test:live`, `package`,
and `check`. Registered CLI commands without implementations fail explicitly.

See [testing](docs/technical-designs/testing.yml), [releasing](docs/technical-designs/releasing.yml), and the
[library design](docs/technical-designs/library.yml).

## License

MIT
