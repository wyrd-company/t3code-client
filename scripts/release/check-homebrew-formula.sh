#!/usr/bin/env bash
# ---
# relationships:
#   implements: releasing
# ---
# Checks whether the tap's existing Homebrew formula should be updated by the
# staged formula, preserving the replay contract:
#   - missing or older tap version -> prints "update" and exits 0
#   - newer tap version -> prints "skip-newer <existing-version>" and exits 0
#   - equal tap version with matching sha256 -> prints "skip-equal <version>" and exits 0
#   - equal tap version with differing or missing sha256 -> prints error and exits 1
#   - existing tap formula whose version cannot be established reliably -> prints error and exits 1
#
# Usage: check-homebrew-formula.sh <existing-formula> <staged-formula> [staged-version]
set -euo pipefail

existing_path="${1:?existing formula path is required}"
staged_path="${2:?staged formula path is required}"
staged_version="${3:-}"

if [[ ! -f "$existing_path" ]]; then
  echo "update"
  exit 0
fi
if [[ ! -f "$staged_path" ]]; then
  echo "::error::Staged formula '$staged_path' does not exist." >&2
  exit 1
fi

node --input-type=module - "$existing_path" "$staged_path" "$staged_version" <<'NODE'
import { readFileSync } from "node:fs";

const [existingPath, stagedPath, stagedVersionArg] = process.argv.slice(2);
const SEMVER_BODY =
  "(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-((?:0|[1-9]\\d*|\\d*[A-Za-z-][0-9A-Za-z-]*)(?:\\.(?:0|[1-9]\\d*|\\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\\+[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*)?";
const SEMVER = new RegExp(`^${SEMVER_BODY}$`);
const TAG_SEMVER = new RegExp(`(?:^|[/@_-]v?|v)(${SEMVER_BODY})$`);
const NPM_TARBALL_SEMVER = new RegExp(`/-/[^/]+-(${SEMVER_BODY})\\.(?:tgz|tar\\.gz)$`);
const ARCHIVE_SEMVER = new RegExp(
  `(?:^|[-_/@]|v)(${SEMVER_BODY})(?:\\.(?:tar\\.(?:gz|xz|bz2|zst)|tgz|zip))?$`,
);

function parseSemVer(raw) {
  const match = SEMVER.exec(raw);
  if (!match) return null;
  return {
    raw,
    major: BigInt(match[1]),
    minor: BigInt(match[2]),
    patch: BigInt(match[3]),
    pre: match[4] === undefined ? null : match[4].split("."),
  };
}

function compareSemVer(a, b) {
  if (a.major !== b.major) return a.major > b.major ? 1 : -1;
  if (a.minor !== b.minor) return a.minor > b.minor ? 1 : -1;
  if (a.patch !== b.patch) return a.patch > b.patch ? 1 : -1;
  if (a.pre === null || b.pre === null) {
    if (a.pre === b.pre) return 0;
    return a.pre === null ? 1 : -1;
  }
  const len = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < len; i += 1) {
    if (i === a.pre.length) return -1;
    if (i === b.pre.length) return 1;
    if (a.pre[i] === b.pre[i]) continue;
    const an = /^\d+$/.test(a.pre[i]);
    const bn = /^\d+$/.test(b.pre[i]);
    if (an && bn) return BigInt(a.pre[i]) > BigInt(b.pre[i]) ? 1 : -1;
    if (an !== bn) return an ? -1 : 1;
    return a.pre[i] > b.pre[i] ? 1 : -1;
  }
  return 0;
}

function versionFromUrl(rawUrl) {
  const clean = rawUrl.split(/[?#]/, 1)[0];
  let pathname = clean;
  try {
    pathname = decodeURIComponent(new URL(clean).pathname);
  } catch {
    // Non-standard URL string; fall back to raw path scanning.
  }

  const ghRelease = pathname.match(/\/releases\/download\/(.+)\/[^/]+$/);
  if (ghRelease) {
    const tag = ghRelease[1];
    const tagMatch = TAG_SEMVER.exec(tag);
    if (tagMatch) return parseSemVer(tagMatch[1]);
    const partVersions = tag
      .split("/")
      .map((part) => TAG_SEMVER.exec(part)?.[1])
      .filter(Boolean)
      .map((raw) => parseSemVer(raw))
      .filter(Boolean);
    if (partVersions.length === 1) return partVersions[0];
  }

  const npmMatch = NPM_TARBALL_SEMVER.exec(pathname);
  if (npmMatch) return parseSemVer(npmMatch[1]);

  const segments = pathname.split("/").filter(Boolean);
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const segMatch = ARCHIVE_SEMVER.exec(segments[i]);
    if (segMatch) return parseSemVer(segMatch[1]);
  }
  return null;
}

function parseFormula(text) {
  let ignoreDepth = 0;
  const versionLines = [];
  const explicitVersions = [];
  const urls = [];
  const sha256s = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    if (ignoreDepth > 0) {
      if (
        /\bdo(?:\s*\|[^|]*\|)?\s*(?:#.*)?$/.test(trimmed) ||
        /^(?:if|unless|case|begin|def|class|module)\b/.test(trimmed)
      ) {
        ignoreDepth += 1;
      }
      if (/^end\b/.test(trimmed)) {
        ignoreDepth -= 1;
      }
      continue;
    }

    if (/^(?:resource|head|bottle|livecheck|test)\b.*\bdo(?:\s*\|[^|]*\|)?\s*(?:#.*)?$/.test(trimmed)) {
      ignoreDepth = 1;
      continue;
    }

    if (/^version\b/.test(trimmed)) {
      versionLines.push(trimmed);
      const match = /^version\s+["']([^"'\r\n]+)["']\s*(?:#.*)?$/.exec(trimmed);
      if (match) explicitVersions.push(match[1]);
      continue;
    }

    const urlMatch = /^url\s+["']([^"'\r\n]+)["'](?:\s*,.*)?(?:\s*#.*)?$/.exec(trimmed);
    if (urlMatch) {
      urls.push(urlMatch[1]);
      continue;
    }

    const shaMatch = /^sha256\s+["']([0-9a-fA-F]{64})["']\s*(?:#.*)?$/.exec(trimmed);
    if (shaMatch) {
      sha256s.push(shaMatch[1].toLowerCase());
    }
  }

  let version = null;
  if (versionLines.length > 0) {
    if (versionLines.length === 1 && explicitVersions.length === 1) {
      version = parseSemVer(explicitVersions[0]);
    }
  } else if (urls.length > 0) {
    let derived = null;
    let consistent = true;
    for (const url of urls) {
      const parsed = versionFromUrl(url);
      if (!parsed) {
        consistent = false;
        break;
      }
      if (!derived) {
        derived = parsed;
      } else if (compareSemVer(derived, parsed) !== 0) {
        consistent = false;
        break;
      }
    }
    if (consistent) version = derived;
  }

  return {
    version,
    sha256: sha256s.length === 1 ? sha256s[0] : null,
  };
}

const existing = parseFormula(readFileSync(existingPath, "utf8"));
const staged = parseFormula(readFileSync(stagedPath, "utf8"));
const stagedVersion = staged.version ?? (stagedVersionArg ? parseSemVer(stagedVersionArg) : null);

if (!existing.version) {
  console.error(
    `::error::Could not reliably determine the version of existing tap formula ${existingPath}.`,
  );
  process.exit(1);
}
if (!stagedVersion) {
  console.error(
    `::error::Could not reliably determine the version of staged formula ${stagedPath}.`,
  );
  process.exit(1);
}

const cmp = compareSemVer(existing.version, stagedVersion);
if (cmp > 0) {
  console.log(`skip-newer ${existing.version.raw}`);
  process.exit(0);
}
if (cmp === 0) {
  if (!existing.sha256 || !staged.sha256 || existing.sha256 !== staged.sha256) {
    console.error(
      `::error::Tap formula ${existingPath} at version ${existing.version.raw} has sha256 ${existing.sha256 ?? "<missing>"}, which differs from staged sha256 ${staged.sha256 ?? "<missing>"}.`,
    );
    process.exit(1);
  }
  console.log(`skip-equal ${existing.version.raw}`);
  process.exit(0);
}

console.log("update");
NODE
