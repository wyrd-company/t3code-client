// ---
// relationships:
//   verifies: releasing
// ---
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { parse } from "yaml";

const readWorkflow = (name: string) =>
  NodeFS.readFileSync(new URL(`../../.github/workflows/${name}.yml`, import.meta.url), "utf8");
const ci = () => readWorkflow("ci");
const publishDocs = () => readWorkflow("publish-docs");
const plan = () =>
  JSON.parse(
    NodeFS.readFileSync(new URL("../../.github/intentional/plan.json", import.meta.url), "utf8"),
  ) as {
    targets: Record<string, { kind: string; release_unit: string; follows: string[] }>;
    hooks: Record<string, { release_unit: string; follows: string[]; tag_input?: string }>;
  };

// Package units are the Intentional release units with an npm projection.
const config = parse(
  NodeFS.readFileSync(new URL("../../.intentional/config.yml", import.meta.url), "utf8"),
) as { "release-units": Record<string, { projections?: { adapter: string }[] }> };
const packageUnits = Object.entries(config["release-units"])
  .filter(([, unit]) => unit.projections?.some((projection) => projection.adapter === "npm"))
  .map(([name]) => name)
  .sort();

describe("release-chain workflow agreements", () => {
  it("declares npm targets for every package unit and homebrew for t3code-cli", () => {
    const releasePlan = plan();
    const npmUnits = Object.values(releasePlan.targets)
      .filter((target) => target.kind === "npm")
      .map((target) => target.release_unit)
      .sort();
    expect(npmUnits).toEqual(packageUnits);
    expect(releasePlan.targets["npm-t3code-cli"]?.follows).toEqual(["npm-t3code-lib"]);
    expect(releasePlan.targets["npm-t3code-mcp"]?.follows).toEqual(["npm-t3code-lib"]);
    expect(releasePlan.targets["homebrew"]).toMatchObject({
      kind: "homebrew",
      release_unit: "t3code-cli",
      follows: ["npm-t3code-cli"],
    });
  });

  it("wires docs release hooks for CLI, MCP and docs units", () => {
    const releasePlan = plan();
    expect(Object.keys(releasePlan.hooks).sort()).toEqual([
      "t3c-docs",
      "t3c-product-docs",
      "t3mcp-docs",
      "t3mcp-product-docs",
    ]);
    for (const hook of Object.values(releasePlan.hooks)) {
      expect(hook.tag_input).toBe("ref");
    }
  });

  it("publishes docs through the v2 reusable workflow without secrets: inherit", () => {
    const workflow = publishDocs();
    expect(workflow).toContain("workflow_call:");
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).not.toContain("branches:");
    expect(workflow).toContain("queue: max");
    expect(workflow).toContain("ensure-product-releases:");
    expect(workflow).toContain("needs: ensure-product-releases");
    expect(workflow).toContain("scripts/release/ensure-product-releases.sh");
    expect(workflow).toMatch(
      /^[ \t]+uses: wyrd-company\/wyrd\.foo\/\.github\/workflows\/publish-docs\.yml@[0-9a-f]{40}[ \t]+# v2[ \t]*$/m,
    );
    expect(workflow).not.toContain("docs-dir");
    expect(workflow).not.toContain("secrets: inherit");
    expect(workflow).toContain("secrets.WYRD_TOOLS_DOCS_PUBLISHER_APP_ID");
    expect(workflow).toContain("secrets.WYRD_TOOLS_DOCS_PUBLISHER_PRIVATE_KEY");
  });

  it("restores per-package GitHub Releases before staging cleanup and guards Homebrew checksum conflicts", () => {
    const release = readWorkflow("release");
    const pkgIdx = release.indexOf("scripts/release/publish-package-releases.sh");
    const notesIdx = release.indexOf(".github/actions/intentional-release/staged/publish-notes.sh");
    expect(pkgIdx).toBeGreaterThan(0);
    expect(notesIdx).toBeGreaterThan(pkgIdx);

    const homebrew = readWorkflow("publish-homebrew");
    expect(homebrew).toContain("scripts/release/check-homebrew-formula.sh");
    expect(homebrew).toContain("skip-equal");
  });
});

describe("release foundation wiring", () => {
  it("runs shared checks once before the package matrix", () => {
    const workflow = ci();
    const [foundation, matrix] = workflow.split("  check:");
    expect(foundation).toContain("  release-foundation:");
    expect(foundation).not.toContain("matrix:");
    for (const command of [
      "scripts/release/check-intents.sh",
      "pnpm run check",
      "pnpm exec tsc --noEmit",
      "pnpm exec vp test run",
    ]) {
      expect(workflow.split(command)).toHaveLength(2);
      expect(foundation).toContain(command);
    }
    expect(foundation).toContain("./.github/actions/intentional-release/install");
    expect(matrix).toContain("needs: release-foundation");
    expect(matrix).toContain("unit: [t3code-lib, t3code-cli, t3code-mcp]");
  });
});

describe("package unit inventory", () => {
  it("names exactly the library, CLI and MCP package units", () => {
    expect(packageUnits).toEqual(["t3code-cli", "t3code-lib", "t3code-mcp"]);
  });

  it("checks every package unit in the CI matrix", () => {
    const matrix = /unit: \[([^\]]+)\]/.exec(ci())![1]!.split(/,\s*/).sort();
    expect(matrix).toEqual(packageUnits);
  });

  it("accepts exactly the package units as release identities", () => {
    const script = new URL("./unit.sh", import.meta.url).pathname;
    const accepted = (unit: string) =>
      NodeChildProcess.spawnSync("bash", [
        "-c",
        'source "$1"; release_unit "$2"',
        "bash",
        script,
        unit,
      ]).status === 0;
    for (const unit of packageUnits) expect(accepted(unit)).toBe(true);
    for (const unit of ["t3c-docs", "t3mcp-docs", "t3c-proxy-docs", "t3code-client", "t3code"])
      expect(accepted(unit)).toBe(false);
  });
});

describe("package dependency build ordering", () => {
  it("builds the selected package and library dependency before CI package typecheck or test", () => {
    const matrix = ci().split("  check:")[1]!;
    const build = matrix.indexOf('pnpm --filter "@wyrd-company/$UNIT..." run build');
    expect(build).toBeGreaterThan(0);
    for (const verb of ["typecheck", "test", "test:live", "package"])
      expect(build).toBeLessThan(matrix.indexOf(`pnpm --filter "@wyrd-company/$UNIT" run ${verb}`));
  });
});
