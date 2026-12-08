#!/usr/bin/env bash
set -euo pipefail
version=$(node -p "require('./package.json').version")
tag="v${version}"
[ "$(gh release view "$tag" --json isDraft --jq .isDraft)" = true ] || { echo "Refusing to stage assets on a published release" >&2; exit 1; }
mkdir -p staged-release
found=0
for file in "$@"; do
  [ -f "$file" ] || continue
  found=1
  cp "$file" "staged-release/stage-${GITHUB_RUN_ID}-$(basename "$file")"
done
[ "$found" = 1 ] || { echo 'No release files to stage' >&2; exit 1; }
gh release upload "$tag" staged-release/* --clobber
