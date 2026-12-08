#!/usr/bin/env bash
# On an internet-connected Linux machine, collect the locked dependencies and
# Apple-silicon runtime needed for a later offline macOS directory build.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "$(uname -s)" != Linux ]]; then echo 'Run this preparation script on Linux.' >&2; exit 1; fi
command -v node >/dev/null && command -v npm >/dev/null && command -v curl >/dev/null && command -v git >/dev/null && command -v sha256sum >/dev/null || { echo 'Install Git, curl, Node.js 22, npm and sha256sum first.' >&2; exit 1; }
[[ "$(node -p 'process.versions.node.split(".")[0]')" = 22 ]] || { echo 'Node.js 22 is required on the Linux machine.' >&2; exit 1; }
git diff --quiet && git diff --cached --quiet || { echo 'Commit or save your local changes first: this bundle uses the committed source.' >&2; exit 1; }
NODE_VERSION=22.22.3
ELECTRON_VERSION=$(node -p "require('./package-lock.json').packages['node_modules/electron'].version")
root=$(mktemp -d "${HOME}/MarkerNote-offline.XXXXXX")
payload="$root/MarkerNote-offline"
mkdir -p "$payload/source" "$payload/downloads" "$payload/npm-cache"
echo "Preparing bundle in $root"
git archive HEAD | tar -xf - -C "$payload/source"
git rev-parse HEAD > "$payload/SOURCE-COMMIT.txt"
(
  cd "$payload/source"
  npm ci --ignore-scripts --os=darwin --cpu=arm64 --cache "$payload/npm-cache" --no-audit --no-fund
  npm ci --offline --ignore-scripts --os=darwin --cpu=arm64 --cache "$payload/npm-cache" --no-audit --no-fund
  node -e 'const e=require("./node_modules/electron/package.json");const fs=require("fs");const key=`electron-v${e.version}-darwin-arm64.zip`;const hash=require("./node_modules/electron/checksums.json")[key];if(!hash) throw new Error("Missing Electron checksum");fs.writeFileSync(process.argv[1],`${hash}  ${key}\n`);' "$payload/downloads/electron.sha256"
)
# The macOS installation must be recreated from cache, not Linux node_modules.
rm -rf -- "$payload/source/node_modules"
(
  cd "$payload/downloads"
  node_archive="node-v${NODE_VERSION}-darwin-arm64.tar.gz"
  electron_archive="electron-v${ELECTRON_VERSION}-darwin-arm64.zip"
  curl --fail --location --retry 3 --output "$node_archive" "https://nodejs.org/dist/v${NODE_VERSION}/${node_archive}"
  curl --fail --location --retry 3 --output SHASUMS256.txt "https://nodejs.org/dist/v${NODE_VERSION}/SHASUMS256.txt"
  grep -F "  $node_archive" SHASUMS256.txt | sha256sum -c -
  curl --fail --location --retry 3 --output "$electron_archive" "https://github.com/electron/electron/releases/download/v${ELECTRON_VERSION}/${electron_archive}"
  sha256sum -c electron.sha256
)
tar -czf "$root/MarkerNote-offline-mac-arm64.tar.gz" -C "$root" MarkerNote-offline
(cd "$root" && sha256sum MarkerNote-offline-mac-arm64.tar.gz > MarkerNote-offline-mac-arm64.tar.gz.sha256)
echo
echo 'Copy BOTH files to your Mac:'
echo "$root/MarkerNote-offline-mac-arm64.tar.gz"
echo "$root/MarkerNote-offline-mac-arm64.tar.gz.sha256"
echo 'Then follow scripts/build-offline-mac.sh in the extracted bundle.'
