#!/usr/bin/env bash
# Run from the extracted offline bundle on an Apple-silicon Mac.
set -euo pipefail
[[ "$(uname -s)" = Darwin && "$(uname -m)" = arm64 ]] || { echo 'This bundle requires an Apple-silicon Mac running native arm64 Terminal.' >&2; exit 1; }
source_dir=$(cd "$(dirname "$0")/.." && pwd)
root=$(cd "$source_dir/.." && pwd)
NODE_VERSION=22.22.3
node_archive="$root/downloads/node-v${NODE_VERSION}-darwin-arm64.tar.gz"
electron_version=$(node_version_file="$source_dir/package-lock.json"; grep -A3 '"node_modules/electron": {' "$node_version_file" | grep '"version"' | head -1 | cut -d '"' -f 4)
electron_archive="$root/downloads/electron-v${electron_version}-darwin-arm64.zip"
(cd "$root/downloads" && grep -F "  node-v${NODE_VERSION}-darwin-arm64.tar.gz" SHASUMS256.txt | shasum -a 256 -c - && shasum -a 256 -c electron.sha256)
mkdir -p "$root/tools"
tar -xzf "$node_archive" -C "$root/tools"
export PATH="$root/tools/node-v${NODE_VERSION}-darwin-arm64/bin:$PATH"
cd "$source_dir"
echo "Using $(node -v) and npm $(npm -v)"
npm ci --offline --ignore-scripts --cache "$root/npm-cache" --no-audit --no-fund
npm test
CSC_IDENTITY_AUTO_DISCOVERY=false npm_config_offline=true npm run dist -- --mac --arm64 --dir --publish never "--config.electronDist=$electron_archive"
echo "Built: $source_dir/dist/mac-arm64/MarkerNote.app"
