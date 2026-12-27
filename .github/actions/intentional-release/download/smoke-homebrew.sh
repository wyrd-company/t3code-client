#!/usr/bin/env bash
set -euo pipefail

if [[ "$RUNNER_OS" == Linux ]]; then
  eval "$(/home/linuxbrew/.linuxbrew/bin/brew shellenv)"
fi
export HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_ANALYTICS=1
export HOMEBREW_CACHE="$RUNNER_TEMP/brew-cache"

asset="$(jq -er '.targets.homebrew.consumer_path.path | split("/") | last' .github/intentional/plan.json)"
tap=intentional-release/smoke
brew tap-new --no-git "$tap"
tap_path="$(brew --repository "$tap")"
cp "$RUNNER_TEMP/staged/$asset" "$tap_path/Formula/$asset"
formula="$tap/${asset%.rb}"
if brew command trust >/dev/null 2>&1; then
  brew trust --formula "$formula"
fi
# Seeds the clean cache at the formula's original URL with the staged file $1.
# Homebrew sees the original formula and checks the file's SHA.
serve_staged() {
  local cache
  cache="$(brew --cache --build-from-source "$formula")"
  test -n "$cache"
  mkdir -p "$(dirname "$cache")"
  cp "$1" "$cache"
}
formula_url() {
  brew info --json=v2 "$formula" | jq -er '.formulae[0].urls.stable.url'
}
seed_npm_dependency() {
  local registry="$1" name="$2" version="$3" file="$4"
  local brew_node_prefix
  if ! brew list --formula node >/dev/null 2>&1; then
    brew install --only-dependencies "$formula"
  fi
  brew_node_prefix="$(brew --prefix node)"
  local manifest
  manifest="$(tar -xOzf "$file" package/package.json)"
  "$brew_node_prefix/bin/node" - "$brew_node_prefix" "$HOMEBREW_CACHE/npm_cache/_cacache" \
    "$registry" "$name" "$version" "$file" "$manifest" <<'JS'
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const [nodePrefix, cachePath, registry, name, version, file, manifestJson] = process.argv.slice(2);
const cacachePath = fs.existsSync(path.join(nodePrefix, "libexec/lib/node_modules/npm/node_modules/cacache"))
  ? path.join(nodePrefix, "libexec/lib/node_modules/npm/node_modules/cacache")
  : path.join(nodePrefix, "lib/node_modules/npm/node_modules/cacache");
const cacache = require(cacachePath);

const base = registry.replace(/\/+$/, "");
const unscoped = name.includes("/") ? name.split("/").pop() : name;
const encodedName = name.replace("/", "%2f");
const tarballUrl = `${base}/${name}/-/${unscoped}-${version}.tgz`;
const packumentUrl = `${base}/${encodedName}`;

const data = fs.readFileSync(file);
const integrity = "sha512-" + crypto.createHash("sha512").update(data).digest("base64");
const shasum = crypto.createHash("sha1").update(data).digest("hex");
const manifest = JSON.parse(manifestJson);
manifest.dist = { ...(manifest.dist ?? {}), tarball: tarballUrl, integrity, shasum };

const packument = Buffer.from(JSON.stringify({
  name,
  "dist-tags": { latest: version },
  versions: { [version]: manifest },
  time: {
    created: "2020-01-01T00:00:00.000Z",
    modified: "2020-01-01T00:00:00.000Z",
    [version]: "2020-01-01T00:00:00.000Z",
  },
}));
const packumentIntegrity = "sha512-" + crypto.createHash("sha512").update(packument).digest("base64");
const now = Date.now();

Promise.all([
  cacache.put(cachePath, `make-fetch-happen:request-cache:${tarballUrl}`, data, {
    integrity,
    metadata: {
      time: now,
      url: tarballUrl,
      reqHeaders: {},
      resHeaders: {
        "cache-control": "public, max-age=31536000, immutable",
        "content-type": "application/octet-stream",
        "content-length": String(data.length),
        date: new Date(now).toUTCString(),
      },
      options: { compress: true },
    },
  }),
  ...[
    "application/json",
    "application/vnd.npm.install-v1+json; q=1.0, application/json; q=0.8, */*",
  ].map((accept) =>
    cacache.put(cachePath, `make-fetch-happen:request-cache:${packumentUrl}`, packument, {
      integrity: packumentIntegrity,
      metadata: {
        time: now,
        url: packumentUrl,
        reqHeaders: {
          accept,
        },
        resHeaders: {
          "cache-control": "public, max-age=31536000, immutable",
          "content-type": "application/json",
          "content-length": String(packument.length),
          date: new Date(now).toUTCString(),
        },
        options: { compress: true },
      },
    }),
  ),
]).catch((error) => {
  console.error(error);
  process.exit(1);
});
JS
}
if [[ -n "${NPM_VERSION:-}" ]]; then
  # The formula installs a package npm does not have yet, by the URL npm will
  # serve it from.
  url="$(formula_url)"
  tarball="$(jq -er --arg url "$url" --arg version "$NPM_VERSION" '
    [.targets.homebrew.follows[] as $target
     | .targets[$target] | select(.kind == "npm") | .consumer_path as $npm
     | $npm.packages[]
      | select("\($npm.registry | rtrimstr("/"))/\(.)/-/\(split("/") | last)-\($version).tgz" == $url)
      | ltrimstr("@") | sub("/"; "-") | "\(.)-\($version).tgz"]
    | first // ""
  ' .github/intentional/plan.json)"
  if [[ -z "$tarball" || ! -f "$RUNNER_TEMP/staged/$tarball" ]]; then
    echo "::error::The formula's URL $url is not the npm tarball URL of a package this release publishes at $NPM_VERSION."
    exit 1
  fi
  serve_staged "$RUNNER_TEMP/staged/$tarball"
  if [[ -n "${NPM_DEPENDENCIES:-}" && "${NPM_DEPENDENCIES}" != "[]" ]]; then
    while IFS=$'\t' read -r dep_target dep_name dep_version dep_file; do
      [[ -n "$dep_file" && "$dep_file" != "$tarball" ]] || continue
      if [[ ! -f "$RUNNER_TEMP/staged/$dep_file" ]]; then
        echo "::error::Missing staged npm dependency tarball $dep_file for Homebrew smoke."
        exit 1
      fi
      dep_registry="$(jq -er --arg target "$dep_target" '.targets[$target].consumer_path.registry' .github/intentional/plan.json)"
      seed_npm_dependency "$dep_registry" "$dep_name" "$dep_version" "$RUNNER_TEMP/staged/$dep_file"
    done < <(jq -r '.[] | [.target, .name, .version, .file] | @tsv' <<<"$NPM_DEPENDENCIES")
  fi
elif [[ -n "${INTENTIONAL_RELEASE_FILES:-}" ]]; then
  # Homebrew chooses the asset for this runner.
  url="$(formula_url)"
  prefix="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/releases/download/$STAGING_TAG/"
  file="${url#"$prefix"}"
  if [[ "$file" == "$url" || "$file" == */* || ! -f "$INTENTIONAL_RELEASE_FILES/$file" ]]; then
    echo "::error::The formula's URL $url does not name a staged release archive."
    exit 1
  fi
  serve_staged "$INTENTIONAL_RELEASE_FILES/$file"
fi
brew install --build-from-source "$formula"
brew test "$formula"
