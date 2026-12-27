// ---
// relationships:
//   verifies: releasing
// ---
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";

const script = new URL("./check-homebrew-formula.sh", import.meta.url).pathname;
const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    NodeFS.rmSync(directory, { recursive: true, force: true });
  }
});

function formula(version: string, sha256: string, comment = "") {
  return `${comment}class T3c < Formula
  desc "Run T3 Code conversations from the terminal and automation"
  homepage "https://github.com/wyrd-company/t3code-client"
  url "https://registry.npmjs.org/@wyrd-company/t3code-cli/-/t3code-cli-${version}.tgz"
  sha256 "${sha256}"
  license "MIT"
end
`;
}

function runCheck(existingContent: string | null, stagedContent: string, stagedVersion = "") {
  const dir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "t3c-hb-check-"));
  directories.push(dir);
  const existingPath = NodePath.join(dir, "existing.rb");
  const stagedPath = NodePath.join(dir, "staged.rb");
  if (existingContent !== null) NodeFS.writeFileSync(existingPath, existingContent);
  NodeFS.writeFileSync(stagedPath, stagedContent);
  return NodeChildProcess.spawnSync(
    "bash",
    [script, existingPath, stagedPath, ...(stagedVersion ? [stagedVersion] : [])],
    { encoding: "utf8" },
  );
}

describe("check-homebrew-formula.sh", () => {
  const shaA = "a".repeat(64);
  const shaB = "b".repeat(64);

  it("fails closed when equal versions have different sha256 checksums", () => {
    const res = runCheck(formula("0.3.5", shaA), formula("0.3.5", shaB), "0.3.5");
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("differs from staged sha256");
  });

  it("returns skip-equal when equal versions have matching sha256 checksums", () => {
    const res = runCheck(
      formula("0.3.5", shaA, "# existing comment\n"),
      formula("0.3.5", shaA, "# staged comment\n"),
      "0.3.5",
    );
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout.trim()).toBe("skip-equal 0.3.5");
  });

  it("returns skip-newer when the tap formula is strictly newer", () => {
    const res = runCheck(formula("0.4.0", shaA), formula("0.3.5", shaB), "0.3.5");
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout.trim()).toBe("skip-newer 0.4.0");
  });

  it("returns update when the tap formula is older or missing", () => {
    const older = runCheck(formula("0.3.4", shaA), formula("0.3.5", shaB), "0.3.5");
    expect(older.status, older.stderr).toBe(0);
    expect(older.stdout.trim()).toBe("update");

    const missing = runCheck(null, formula("0.3.5", shaB), "0.3.5");
    expect(missing.status, missing.stderr).toBe(0);
    expect(missing.stdout.trim()).toBe("update");
  });

  it("fails closed when an existing formula version cannot be established reliably", () => {
    const handEdited = formula("0.3.5", shaA).replace(
      '  license "MIT"\n',
      '  version("0.3.5")\n  license "MIT"\n',
    );
    const res = runCheck(handEdited, formula("0.3.5", shaB), "0.3.5");
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("Could not reliably determine the version");
  });
});
