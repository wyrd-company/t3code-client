#!/usr/bin/env bash
# ---
# relationships:
#   implements: releasing
# ---
# Ensure every npm package unit in the release plan has a public GitHub Release
# on its own code tag carrying the verified tarball staged by build.yml and its
# changelog section, before publish-notes.sh removes staged files from the
# staging draft. On a retry (even after staged assets were cleaned up), verifies
# existing package Release assets against STAGED digests without altering
# existing Latest flags.
#
# Usage: publish-package-releases.sh <staging-tag>
# PLAN holds the release plan JSON, STAGED holds build.yml's staged files JSON,
# GITHUB_REPOSITORY names owner/repo, and GH_TOKEN has contents:write.
set -euo pipefail

staging_tag="${1:?the staging release tag is required}"
repo="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
plan="${PLAN:?PLAN is required}"
staged="${STAGED:?STAGED is required}"

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/release/unit.sh
source "$script_dir/unit.sh"

scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT

sha256_of() {
  local sum
  sum="$(sha256sum <"$1")"
  printf '%s\n' "${sum%% *}"
}

mapfile -t targets < <(jq -r '
  .targets | to_entries | sort_by(.key)[]
  | select(.value.kind == "npm")
  | "\(.key)\t\(.value.release_unit)"
' <<<"$plan")

for entry in "${targets[@]}"; do
  [[ -n "$entry" ]] || continue
  IFS=$'\t' read -r target unit_name <<<"$entry"
  release_unit "$unit_name"

  pkg_tag="$(jq -er --arg unit "$unit" '.units[] | select(.id == $unit) | .tag' <<<"$plan")"
  version="$(jq -er --arg unit "$unit" '.units[] | select(.id == $unit) | .version' <<<"$plan")"

  prerelease=false
  if [[ "${version%%+*}" == *-* ]]; then
    prerelease=true
  fi
  latest=false
  if [[ "$unit" == t3code-cli && "$prerelease" == false ]]; then
    latest=true
  fi

  mapfile -t files < <(jq -r --arg target "$target" '
    (.targets[$target].files // [])[] | "\(.name)\t\(.sha256)"
  ' <<<"$staged")
  if ((${#files[@]} == 0)); then
    echo "::error::Target $target ($pkg_tag) has no staged files in STAGED." >&2
    exit 1
  fi

  exists=false
  is_draft=false
  release_json=""
  if release_json="$(gh release view --repo "$repo" --json isDraft,assets -- "$pkg_tag" 2>/dev/null)"; then
    exists=true
    is_draft="$(jq -r '.isDraft' <<<"$release_json")"
  fi

  for file_entry in "${files[@]}"; do
    [[ -n "$file_entry" ]] || continue
    IFS=$'\t' read -r asset expected_sha <<<"$file_entry"

    has_asset=false
    if [[ "$exists" == true ]]; then
      if jq -e --arg asset "$asset" '[.assets[].name] | index($asset) != null' <<<"$release_json" >/dev/null; then
        has_asset=true
      fi
    fi

    if [[ "$has_asset" == true ]]; then
      verify_dir="$scratch/verify-$target"
      rm -rf "$verify_dir"
      mkdir -p "$verify_dir"
      gh release download "$pkg_tag" --repo "$repo" --pattern "$asset" --dir "$verify_dir"
      actual_sha="$(sha256_of "$verify_dir/$asset")"
      if [[ "$actual_sha" != "$expected_sha" ]]; then
        echo "::error::GitHub Release $pkg_tag carries $asset with sha256 $actual_sha, expected $expected_sha." >&2
        exit 1
      fi
      echo "Verified existing asset $asset on GitHub Release $pkg_tag."
      continue
    fi

    dl_dir="$scratch/download-$target"
    rm -rf "$dl_dir"
    mkdir -p "$dl_dir"
    gh release download "$staging_tag" --repo "$repo" --pattern "$asset" --dir "$dl_dir"
    staged_sha="$(sha256_of "$dl_dir/$asset")"
    if [[ "$staged_sha" != "$expected_sha" ]]; then
      echo "::error::Staged asset $asset on $staging_tag has sha256 $staged_sha, expected $expected_sha." >&2
      exit 1
    fi

    if [[ "$exists" == false ]]; then
      notes="$scratch/${unit}-${version}.md"
      bash "$script_dir/extract-release-notes.sh" "$version" "$package_dir/CHANGELOG.md" "$notes"
      echo "Creating public GitHub Release $pkg_tag with $asset."
      gh release create "$pkg_tag" "$dl_dir/$asset" \
        --repo "$repo" \
        --title "$pkg_tag" \
        --notes-file "$notes" \
        --prerelease="$prerelease" \
        --latest="$latest" \
        --verify-tag
      exists=true
      is_draft=false
      release_json="$(gh release view --repo "$repo" --json isDraft,assets -- "$pkg_tag")"
    else
      echo "Uploading $asset to GitHub Release $pkg_tag."
      gh release upload "$pkg_tag" "$dl_dir/$asset" --repo "$repo"
      release_json="$(gh release view --repo "$repo" --json isDraft,assets -- "$pkg_tag")"
    fi

    verify_dir="$scratch/verify-after-$target"
    rm -rf "$verify_dir"
    mkdir -p "$verify_dir"
    gh release download "$pkg_tag" --repo "$repo" --pattern "$asset" --dir "$verify_dir"
    published_sha="$(sha256_of "$verify_dir/$asset")"
    if [[ "$published_sha" != "$expected_sha" ]]; then
      echo "::error::Uploaded asset $asset on GitHub Release $pkg_tag has sha256 $published_sha, expected $expected_sha." >&2
      exit 1
    fi
  done

  if [[ "$pkg_tag" != "$staging_tag" && "$is_draft" == true ]]; then
    echo "Publishing draft GitHub Release $pkg_tag."
    gh release edit --repo "$repo" \
      --verify-tag \
      --draft=false \
      --prerelease="$prerelease" \
      --latest="$latest" \
      -- "$pkg_tag"
  fi
done
