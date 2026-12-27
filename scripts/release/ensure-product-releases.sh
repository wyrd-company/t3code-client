#!/usr/bin/env bash
# ---
# relationships:
#   implements: releasing
# ---
# Ensure each product declared in docs/user/docs.yml has a public (non-draft)
# GitHub Release on its primary code tag before calling the wyrd.foo docs
# publisher. Creates missing product Releases from the unit's changelog section
# and publishes an existing draft Release if the product's tag is the staging
# draft of the current release.
set -euo pipefail

docs_file="${1:-docs/user/docs.yml}"
repo="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/release/unit.sh
source "$script_dir/unit.sh"

products="$(node --input-type=module - "$docs_file" <<'JS'
import * as fs from "node:fs";
const text = fs.readFileSync(process.argv[2], "utf8");
const lines = text.split(/\r?\n/);
let inProducts = false;
let current = null;
const products = [];
for (const line of lines) {
  if (!inProducts) {
    if (/^products:\s*$/.test(line)) inProducts = true;
    continue;
  }
  if (/^\S/.test(line)) break;
  const productMatch = /^  ([A-Za-z0-9_-]+):\s*$/.exec(line);
  if (productMatch) {
    current = { key: productMatch[1], unit: "", version: "" };
    products.push(current);
    continue;
  }
  if (!current) continue;
  const fieldMatch = /^    (release-unit|version):\s*["']?([^"'\s#]+)["']?/.exec(line);
  if (fieldMatch) {
    if (fieldMatch[1] === "release-unit") current.unit = fieldMatch[2];
    if (fieldMatch[1] === "version") current.version = fieldMatch[2];
  }
}
for (const product of products) {
  if (!product.unit || !product.version) {
    throw new Error(`Product ${product.key} in ${process.argv[2]} is missing release-unit or version.`);
  }
  console.log(`${product.unit}\t${product.version}`);
}
JS
)"

scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT

while IFS=$'\t' read -r unit_name version; do
  [[ -n "$unit_name" ]] || continue
  if [[ "$version" == "0.0.0" ]]; then
    continue
  fi
  release_unit "$unit_name"
  tag="${unit}@${version}"
  prerelease=false
  if [[ "${version%%+*}" == *-* ]]; then
    prerelease=true
  fi
  latest=false
  if [[ "$unit" == t3code-cli && "$prerelease" == false ]]; then
    latest=true
  fi

  if release_json="$(gh release view --repo "$repo" --json isDraft -- "$tag" 2>/dev/null)"; then
    is_draft="$(jq -r '.isDraft' <<<"$release_json")"
    if [[ "$is_draft" == "false" ]]; then
      echo "GitHub Release $tag is already public."
      continue
    fi
    echo "Publishing draft GitHub Release $tag."
    gh release edit --repo "$repo" \
      --verify-tag \
      --draft=false \
      --prerelease="$prerelease" \
      --latest="$latest" \
      -- "$tag"
    continue
  fi

  notes="$scratch/${unit}-${version}.md"
  bash "$script_dir/extract-release-notes.sh" "$version" "$package_dir/CHANGELOG.md" "$notes"
  echo "Creating public GitHub Release $tag."
  gh release create "$tag" \
    --repo "$repo" \
    --title "$tag" \
    --notes-file "$notes" \
    --prerelease="$prerelease" \
    --latest="$latest" \
    --verify-tag
done <<<"$products"
