#!/usr/bin/env bash
# Update pnpm-lock.yaml and the CLI npm-shrinkwrap.json after intentional apply.
set -euo pipefail
if ! command -v pnpm >/dev/null 2>&1; then
  npm install --global pnpm@12.30.1
fi
pnpm install --lockfile-only
pnpm install --frozen-lockfile
pnpm run build
pnpm --filter @wyrd-company/t3code-cli exec node scripts/shrinkwrap.mjs
