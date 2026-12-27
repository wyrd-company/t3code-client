// ---
// relationships:
//   verifies: releasing
// ---
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";

const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0)) {
    NodeFS.rmSync(directory, { recursive: true, force: true });
  }
});

interface ReleaseState {
  isDraft: boolean;
  latest?: boolean;
  assets: Record<string, string>;
}

function sha256(content: string): string {
  return NodeCrypto.createHash("sha256").update(content).digest("hex");
}

interface FixtureOptions {
  corruptUploads?: Record<string, string>;
}

function createFixture(
  initialReleases: Record<string, ReleaseState>,
  options: FixtureOptions = {},
) {
  const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "t3c-pkg-releases-"));
  directories.push(root);

  for (const file of ["publish-package-releases.sh", "extract-release-notes.sh", "unit.sh"]) {
    const dest = NodePath.join(root, "scripts/release", file);
    NodeFS.mkdirSync(NodePath.dirname(dest), { recursive: true });
    NodeFS.copyFileSync(new URL(`./${file}`, import.meta.url), dest);
    NodeFS.chmodSync(dest, 0o755);
  }
  const publishNotesDest = NodePath.join(
    root,
    ".github/actions/intentional-release/staged/publish-notes.sh",
  );
  NodeFS.mkdirSync(NodePath.dirname(publishNotesDest), { recursive: true });
  NodeFS.copyFileSync(
    new URL("../../.github/actions/intentional-release/staged/publish-notes.sh", import.meta.url),
    publishNotesDest,
  );
  NodeFS.chmodSync(publishNotesDest, 0o755);

  const packageVersions: ReadonlyArray<readonly [string, string]> = [
    ["t3code-lib", "0.13.1"],
    ["t3code-cli", "0.3.5"],
    ["t3code-mcp", "0.3.3"],
  ];
  for (const [pkg, version] of packageVersions) {
    const dir = NodePath.join(root, "packages", pkg);
    NodeFS.mkdirSync(dir, { recursive: true });
    NodeFS.writeFileSync(
      NodePath.join(dir, "CHANGELOG.md"),
      `# Changelog\n\n## ${version}\n\n- ${pkg} release note.\n`,
    );
  }

  const statePath = NodePath.join(root, "state.json");
  const logPath = NodePath.join(root, "gh.log");
  NodeFS.writeFileSync(statePath, JSON.stringify(initialReleases, null, 2));

  const binDir = NodePath.join(root, "bin");
  NodeFS.mkdirSync(binDir, { recursive: true });
  const ghPath = NodePath.join(binDir, "gh");
  NodeFS.writeFileSync(
    ghPath,
    `#!/usr/bin/env node
import * as fs from "node:fs";
import * as path from "node:path";

const statePath = ${JSON.stringify(statePath)};
const logPath = ${JSON.stringify(logPath)};
const corruptUploads = ${JSON.stringify(options.corruptUploads ?? {})};
const args = process.argv.slice(2);
fs.appendFileSync(logPath, args.join(" ") + "\\n");

const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
const save = () => fs.writeFileSync(statePath, JSON.stringify(state, null, 2));

if (args[0] !== "release") process.exit(0);
const sub = args[1];

const flagValue = (name) => {
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === name) return args[i + 1];
    if (args[i]?.startsWith(name + "=")) return args[i].slice(name.length + 1);
  }
  return undefined;
};

if (sub === "view") {
  const dashIdx = args.indexOf("--");
  const tag = dashIdx >= 0 ? args[dashIdx + 1] : undefined;
  const jsonField = flagValue("--json");
  const jqExpr = flagValue("--jq");
  if (!tag) {
    // Latest release lookup
    const latestEntry = Object.entries(state).find(([, r]) => !r.isDraft && r.latest);
    if (!latestEntry) {
      process.stderr.write("release not found\\n");
      process.exit(1);
    }
    if (jqExpr === ".tagName") {
      console.log(latestEntry[0]);
    } else {
      console.log(JSON.stringify({ tagName: latestEntry[0] }));
    }
    process.exit(0);
  }
  const rel = state[tag];
  if (!rel) {
    process.stderr.write("release not found\\n");
    process.exit(1);
  }
  const out = {
    isDraft: Boolean(rel.isDraft),
    assets: Object.keys(rel.assets ?? {}).map((name) => ({ name })),
    tagName: tag,
  };
  if (jsonField === "isDraft,assets") {
    console.log(JSON.stringify({ isDraft: out.isDraft, assets: out.assets }));
  } else {
    console.log(JSON.stringify(out));
  }
  process.exit(0);
}

if (sub === "download") {
  const tag = args[2];
  const pattern = flagValue("--pattern");
  const dir = flagValue("--dir");
  const rel = state[tag];
  if (!rel || !rel.assets || !(pattern in rel.assets)) {
    process.stderr.write(\`asset \${pattern} not found on \${tag}\\n\`);
    process.exit(1);
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, pattern), rel.assets[pattern], "utf8");
  process.exit(0);
}

if (sub === "create") {
  const tag = args[2];
  const assetPath = args[3] && !args[3].startsWith("-") ? args[3] : undefined;
  const latest = flagValue("--latest") === "true";
  if (latest) {
    for (const r of Object.values(state)) r.latest = false;
  }
  state[tag] = {
    isDraft: false,
    latest,
    assets: {},
  };
  if (assetPath) {
    const assetName = path.basename(assetPath);
    state[tag].assets[assetName] =
      assetName in corruptUploads ? corruptUploads[assetName] : fs.readFileSync(assetPath, "utf8");
  }
  save();
  process.exit(0);
}

if (sub === "upload") {
  const tag = args[2];
  const assetPath = args[3];
  const rel = state[tag];
  if (!rel) {
    process.stderr.write(\`release \${tag} not found\\n\`);
    process.exit(1);
  }
  const assetName = path.basename(assetPath);
  rel.assets[assetName] =
    assetName in corruptUploads ? corruptUploads[assetName] : fs.readFileSync(assetPath, "utf8");
  save();
  process.exit(0);
}

if (sub === "delete-asset") {
  const dashIdx = args.indexOf("--");
  const tag = args[dashIdx + 1];
  const asset = args[dashIdx + 2];
  if (state[tag]?.assets) {
    delete state[tag].assets[asset];
    save();
  }
  process.exit(0);
}

if (sub === "edit") {
  const dashIdx = args.indexOf("--");
  const tag = args[dashIdx + 1];
  const rel = state[tag];
  if (!rel) process.exit(1);
  if (flagValue("--draft") === "false") rel.isDraft = false;
  const latestFlag = flagValue("--latest");
  if (latestFlag === "true") {
    for (const r of Object.values(state)) r.latest = false;
    rel.latest = true;
  } else if (latestFlag === "false") {
    rel.latest = false;
  }
  save();
  process.exit(0);
}
`,
  );
  NodeFS.chmodSync(ghPath, 0o755);

  const readState = () =>
    JSON.parse(NodeFS.readFileSync(statePath, "utf8")) as Record<string, ReleaseState>;
  const readCalls = () =>
    NodeFS.existsSync(logPath)
      ? NodeFS.readFileSync(logPath, "utf8").trim().split("\n").filter(Boolean)
      : [];

  return { root, binDir, readState, readCalls };
}

function runScript(
  fixture: { root: string; binDir: string },
  scriptRelPath: string,
  tag: string,
  plan: unknown,
  staged: unknown,
) {
  return NodeChildProcess.spawnSync("bash", [NodePath.join(fixture.root, scriptRelPath), tag], {
    cwd: fixture.root,
    encoding: "utf8",
    env: {
      ...process.env,
      GITHUB_REPOSITORY: "wyrd-company/t3code-client",
      GH_TOKEN: "test-token",
      PLAN: JSON.stringify(plan),
      STAGED: JSON.stringify(staged),
      PATH: `${fixture.binDir}:${process.env["PATH"] ?? ""}`,
    },
  });
}

describe("publish-package-releases.sh + publish-notes.sh", () => {
  const libBytes = "lib-tarball-bytes";
  const cliBytes = "cli-tarball-bytes";
  const mcpBytes = "mcp-tarball-bytes";
  const formulaBytes = "class T3c < Formula\nend\n";

  const combinedPlan = {
    units: [
      { id: "t3c-docs", version: "0.4.16", tag: "t3c-docs@0.4.16" },
      { id: "t3code-cli", version: "0.3.5", tag: "t3code-cli@0.3.5" },
      { id: "t3code-lib", version: "0.13.1", tag: "t3code-lib@0.13.1" },
      { id: "t3code-mcp", version: "0.3.3", tag: "t3code-mcp@0.3.3" },
    ],
    targets: {
      "npm-t3code-lib": { kind: "npm", release_unit: "t3code-lib" },
      "npm-t3code-cli": { kind: "npm", release_unit: "t3code-cli" },
      "npm-t3code-mcp": { kind: "npm", release_unit: "t3code-mcp" },
      homebrew: { kind: "homebrew", release_unit: "t3code-cli" },
    },
  };

  const combinedStaged = {
    targets: {
      "npm-t3code-lib": {
        files: [{ name: "wyrd-company-t3code-lib-0.13.1.tgz", sha256: sha256(libBytes) }],
      },
      "npm-t3code-cli": {
        files: [{ name: "wyrd-company-t3code-cli-0.3.5.tgz", sha256: sha256(cliBytes) }],
      },
      "npm-t3code-mcp": {
        files: [{ name: "wyrd-company-t3code-mcp-0.3.3.tgz", sha256: sha256(mcpBytes) }],
      },
      homebrew: {
        files: [{ name: "t3c.rb", sha256: sha256(formulaBytes) }],
      },
    },
  };

  it("restores all per-package tarballs before staging cleanup and supports retries", () => {
    const fixture = createFixture({
      // Staging draft on t3c-docs@0.4.16 holds all staged files.
      "t3c-docs@0.4.16": {
        isDraft: true,
        assets: {
          "wyrd-company-t3code-lib-0.13.1.tgz": libBytes,
          "wyrd-company-t3code-cli-0.3.5.tgz": cliBytes,
          "wyrd-company-t3code-mcp-0.3.3.tgz": mcpBytes,
          "t3c.rb": formulaBytes,
        },
      },
      // Simulate ensure-product-releases.sh having already created public CLI release without asset.
      "t3code-cli@0.3.5": {
        isDraft: false,
        latest: true,
        assets: {},
      },
    });

    const first = runScript(
      fixture,
      "scripts/release/publish-package-releases.sh",
      "t3c-docs@0.4.16",
      combinedPlan,
      combinedStaged,
    );
    expect(first.status, first.stderr).toBe(0);

    const notes = runScript(
      fixture,
      ".github/actions/intentional-release/staged/publish-notes.sh",
      "t3c-docs@0.4.16",
      combinedPlan,
      combinedStaged,
    );
    expect(notes.status, notes.stderr).toBe(0);

    const stateAfterFirst = fixture.readState();
    expect(stateAfterFirst["t3code-lib@0.13.1"]).toEqual({
      isDraft: false,
      latest: false,
      assets: { "wyrd-company-t3code-lib-0.13.1.tgz": libBytes },
    });
    expect(stateAfterFirst["t3code-cli@0.3.5"]).toEqual({
      isDraft: false,
      latest: true,
      assets: { "wyrd-company-t3code-cli-0.3.5.tgz": cliBytes },
    });
    expect(stateAfterFirst["t3code-mcp@0.3.3"]).toEqual({
      isDraft: false,
      latest: false,
      assets: { "wyrd-company-t3code-mcp-0.3.3.tgz": mcpBytes },
    });
    expect(stateAfterFirst["t3c-docs@0.4.16"]).toEqual({
      isDraft: false,
      latest: false,
      assets: {},
    });

    // Retry after staging assets have already been deleted from t3c-docs@0.4.16.
    const retryPkg = runScript(
      fixture,
      "scripts/release/publish-package-releases.sh",
      "t3c-docs@0.4.16",
      combinedPlan,
      combinedStaged,
    );
    expect(retryPkg.status, retryPkg.stderr).toBe(0);
    const retryNotes = runScript(
      fixture,
      ".github/actions/intentional-release/staged/publish-notes.sh",
      "t3c-docs@0.4.16",
      combinedPlan,
      combinedStaged,
    );
    expect(retryNotes.status, retryNotes.stderr).toBe(0);
    expect(fixture.readState()).toEqual(stateAfterFirst);
  });

  it("fails closed on retry if an existing package Release carries different bytes", () => {
    const fixture = createFixture({
      "t3c-docs@0.4.16": { isDraft: false, assets: {} },
      "t3code-cli@0.3.5": {
        isDraft: false,
        latest: true,
        assets: { "wyrd-company-t3code-cli-0.3.5.tgz": cliBytes },
      },
      "t3code-lib@0.13.1": {
        isDraft: false,
        latest: false,
        assets: { "wyrd-company-t3code-lib-0.13.1.tgz": "tampered-bytes" },
      },
    });
    const res = runScript(
      fixture,
      "scripts/release/publish-package-releases.sh",
      "t3c-docs@0.4.16",
      combinedPlan,
      combinedStaged,
    );
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("wyrd-company-t3code-lib-0.13.1.tgz");
    expect(res.stderr).toContain("expected");
  });

  it("fails closed when post-upload checksum verification detects corrupted uploaded bytes", () => {
    const fixture = createFixture(
      {
        "t3c-docs@0.4.16": {
          isDraft: true,
          assets: {
            "wyrd-company-t3code-lib-0.13.1.tgz": libBytes,
            "wyrd-company-t3code-cli-0.3.5.tgz": cliBytes,
            "wyrd-company-t3code-mcp-0.3.3.tgz": mcpBytes,
            "t3c.rb": formulaBytes,
          },
        },
        "t3code-cli@0.3.5": {
          isDraft: false,
          latest: true,
          assets: {},
        },
      },
      {
        corruptUploads: {
          "wyrd-company-t3code-cli-0.3.5.tgz": "corrupted-uploaded-bytes",
        },
      },
    );

    const res = runScript(
      fixture,
      "scripts/release/publish-package-releases.sh",
      "t3c-docs@0.4.16",
      combinedPlan,
      combinedStaged,
    );
    expect(res.status).toBe(1);
    expect(res.stderr).toContain(
      "Uploaded asset wyrd-company-t3code-cli-0.3.5.tgz on GitHub Release t3code-cli@0.3.5",
    );
    expect(res.stderr).toContain("expected");
    expect(fixture.readState()["t3c-docs@0.4.16"]?.isDraft).toBe(true);
    expect(fixture.readState()["t3c-docs@0.4.16"]?.assets).toHaveProperty(
      "wyrd-company-t3code-cli-0.3.5.tgz",
      cliBytes,
    );
  });

  it("retains the staging package's own tarball when the staging tag is a package tag", () => {
    const cliLibPlan = {
      units: [
        { id: "t3code-cli", version: "0.3.5", tag: "t3code-cli@0.3.5" },
        { id: "t3code-lib", version: "0.13.1", tag: "t3code-lib@0.13.1" },
      ],
      targets: {
        "npm-t3code-cli": { kind: "npm", release_unit: "t3code-cli" },
        "npm-t3code-lib": { kind: "npm", release_unit: "t3code-lib" },
        homebrew: { kind: "homebrew", release_unit: "t3code-cli" },
      },
    };
    const cliLibStaged = {
      targets: {
        "npm-t3code-cli": {
          files: [{ name: "wyrd-company-t3code-cli-0.3.5.tgz", sha256: sha256(cliBytes) }],
        },
        "npm-t3code-lib": {
          files: [{ name: "wyrd-company-t3code-lib-0.13.1.tgz", sha256: sha256(libBytes) }],
        },
        homebrew: {
          files: [{ name: "t3c.rb", sha256: sha256(formulaBytes) }],
        },
      },
    };
    const fixture = createFixture({
      "t3code-cli@0.3.5": {
        isDraft: true,
        assets: {
          "wyrd-company-t3code-cli-0.3.5.tgz": cliBytes,
          "wyrd-company-t3code-lib-0.13.1.tgz": libBytes,
          "t3c.rb": formulaBytes,
        },
      },
    });

    const pkgRes = runScript(
      fixture,
      "scripts/release/publish-package-releases.sh",
      "t3code-cli@0.3.5",
      cliLibPlan,
      cliLibStaged,
    );
    expect(pkgRes.status, pkgRes.stderr).toBe(0);

    const notesRes = runScript(
      fixture,
      ".github/actions/intentional-release/staged/publish-notes.sh",
      "t3code-cli@0.3.5",
      cliLibPlan,
      cliLibStaged,
    );
    expect(notesRes.status, notesRes.stderr).toBe(0);

    const finalState = fixture.readState();
    expect(finalState["t3code-cli@0.3.5"]?.assets).toEqual({
      "wyrd-company-t3code-cli-0.3.5.tgz": cliBytes,
    });
    expect(finalState["t3code-cli@0.3.5"]?.isDraft).toBe(false);
    expect(finalState["t3code-lib@0.13.1"]?.assets).toEqual({
      "wyrd-company-t3code-lib-0.13.1.tgz": libBytes,
    });
    expect(finalState["t3code-lib@0.13.1"]?.latest).toBe(false);
  });
});
