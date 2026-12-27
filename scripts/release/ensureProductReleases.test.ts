// ---
// relationships:
//   verifies: releasing
// ---
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";

const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0))
    NodeFS.rmSync(directory, { recursive: true, force: true });
});

function createRepoFixture(options: {
  cliVersion: string;
  mcpVersion: string;
  releases: Record<string, { isDraft: boolean }>;
}) {
  const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "t3c-product-releases-"));
  directories.push(root);
  for (const file of ["ensure-product-releases.sh", "extract-release-notes.sh", "unit.sh"]) {
    const dest = NodePath.join(root, "scripts/release", file);
    NodeFS.mkdirSync(NodePath.dirname(dest), { recursive: true });
    NodeFS.copyFileSync(new URL(`./${file}`, import.meta.url), dest);
    NodeFS.chmodSync(dest, 0o755);
  }
  NodeFS.mkdirSync(NodePath.join(root, "docs/user"), { recursive: true });
  NodeFS.writeFileSync(
    NodePath.join(root, "docs/user/docs.yml"),
    `schemaVersion: 1
products:
  t3c:
    name: t3c
    version: ${options.cliVersion}
    docs-version: 0.4.16
    release-unit: t3code-cli
  t3mcp:
    name: t3mcp
    version: ${options.mcpVersion}
    docs-version: 0.1.13
    release-unit: t3code-mcp
`,
  );
  NodeFS.mkdirSync(NodePath.join(root, "packages/t3code-cli"), { recursive: true });
  NodeFS.writeFileSync(
    NodePath.join(root, "packages/t3code-cli/CHANGELOG.md"),
    `# Changelog\n\n## ${options.cliVersion}\n\n- CLI release note.\n`,
  );
  NodeFS.mkdirSync(NodePath.join(root, "packages/t3code-mcp"), { recursive: true });
  NodeFS.writeFileSync(
    NodePath.join(root, "packages/t3code-mcp/CHANGELOG.md"),
    `# Changelog\n\n## ${options.mcpVersion}\n\n- MCP release note.\n`,
  );

  const bin = NodePath.join(root, "bin");
  const log = NodePath.join(root, "gh.log");
  const state = NodePath.join(root, "releases.json");
  NodeFS.mkdirSync(bin, { recursive: true });
  NodeFS.writeFileSync(state, JSON.stringify(options.releases));
  const gh = NodePath.join(bin, "gh");
  NodeFS.writeFileSync(
    gh,
    `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$*" >> ${JSON.stringify(log)}
if [[ "$1" == release && "$2" == view ]]; then
  tag="\${@: -1}"
  node -e '
    const fs = require("node:fs");
    const releases = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const rel = releases[process.argv[2]];
    if (!rel) process.exit(1);
    console.log(JSON.stringify(rel));
  ' ${JSON.stringify(state)} "$tag"
  exit $?
fi
exit 0
`,
  );
  NodeFS.chmodSync(gh, 0o755);
  return { root, bin, log };
}

function runScript(fixture: { root: string; bin: string; log: string }) {
  const result = NodeChildProcess.spawnSync(
    "bash",
    [
      NodePath.join(fixture.root, "scripts/release/ensure-product-releases.sh"),
      "docs/user/docs.yml",
    ],
    {
      cwd: fixture.root,
      encoding: "utf8",
      env: {
        ...process.env,
        GITHUB_REPOSITORY: "wyrd-company/t3code-client",
        PATH: `${fixture.bin}:${process.env["PATH"] ?? ""}`,
      },
    },
  );
  const calls = NodeFS.existsSync(fixture.log)
    ? NodeFS.readFileSync(fixture.log, "utf8").trim().split("\n").filter(Boolean)
    : [];
  return { ...result, calls };
}

describe("ensure-product-releases.sh", () => {
  it("creates missing public Releases for a combined product/docs cut and skips already-public ones", () => {
    const fixture = createRepoFixture({
      cliVersion: "0.3.5",
      mcpVersion: "0.3.2",
      releases: {
        "t3code-mcp@0.3.2": { isDraft: false },
      },
    });
    const result = runScript(fixture);
    expect(result.status, result.stderr).toBe(0);
    expect(result.calls.some((call) => call.startsWith("release create t3code-cli@0.3.5"))).toBe(
      true,
    );
    expect(result.calls.some((call) => call.includes("--latest=true"))).toBe(true);
    expect(result.calls.some((call) => call.includes("create t3code-mcp@0.3.2"))).toBe(false);
    expect(
      result.calls.some((call) => call.includes("edit") && call.includes("t3code-mcp@0.3.2")),
    ).toBe(false);
  });

  it("publishes an existing draft product Release and creates a missing secondary product Release as non-latest", () => {
    const fixture = createRepoFixture({
      cliVersion: "0.3.5",
      mcpVersion: "0.3.3",
      releases: {
        "t3code-cli@0.3.5": { isDraft: true },
      },
    });
    const result = runScript(fixture);
    expect(result.status, result.stderr).toBe(0);
    expect(
      result.calls.some(
        (call) =>
          call.includes("release edit") &&
          call.includes("--draft=false") &&
          call.includes("--latest=true") &&
          call.endsWith("-- t3code-cli@0.3.5"),
      ),
    ).toBe(true);
    expect(
      result.calls.some(
        (call) =>
          call.startsWith("release create t3code-mcp@0.3.3") && call.includes("--latest=false"),
      ),
    ).toBe(true);
  });
});
