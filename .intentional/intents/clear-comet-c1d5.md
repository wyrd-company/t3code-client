---
t3code-cli: minor
---

Target stock T3 Code 0.1.14 over protocol 2. Use `t3c thread move` to move an idle thread on its selected server, `t3c tools list` with a project or thread ID to see effective MCP server and skill switches, and `t3c server pressure` to read host memory, CPU, I/O and disk pressure. Use `t3c usage summary --max-stale-ms` to bound reuse of a completed scan. For a fresh read that waits on slow sources, use `--await-refresh` and omit the age bound. Update Homebrew installs with `brew update` followed by `brew upgrade wyrd-company/tools/t3c`.
