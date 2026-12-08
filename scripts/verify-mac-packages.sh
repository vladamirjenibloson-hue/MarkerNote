#!/bin/bash
# Verify both architecture pairs after packaging or after downloading a release.
set -euo pipefail
version="${1:?Version required}"
package_dir="${2:-dist}"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/markernote-mac-check.XXXXXX")
mounted=""
cleanup() {
  if [ -n "$mounted" ]; then hdiutil detach "$mounted" -quiet || true; fi
  rm -rf "$tmp"
}
trap cleanup EXIT

for arch in arm64 x64; do
  if [ "$arch" = arm64 ]; then suffix="-arm64"; else suffix=""; fi
  dmg="$package_dir/MarkerNote-${version}${suffix}.dmg"
  archive="$package_dir/MarkerNote-${version}${suffix}-mac.zip"
  echo "Checking $arch: $dmg and $archive"
  test -s "$dmg" && test -s "$archive"
  hdiutil verify "$dmg"
  mountpoint="$tmp/mount-$arch"
  mkdir -p "$mountpoint" "$tmp/copied-$arch" "$tmp/zip-$arch"
  hdiutil attach "$dmg" -readonly -nobrowse -mountpoint "$mountpoint" -quiet
  mounted="$mountpoint"
  test -d "$mountpoint/MarkerNote.app"
  # Copy off the mounted image and read the entire bundle, including symlinks.
  ditto "$mountpoint/MarkerNote.app" "$tmp/copied-$arch/MarkerNote.app"
  diff -qr "$mountpoint/MarkerNote.app" "$tmp/copied-$arch/MarkerNote.app"
  test -x "$tmp/copied-$arch/MarkerNote.app/Contents/MacOS/MarkerNote"
  test -s "$tmp/copied-$arch/MarkerNote.app/Contents/Resources/app.asar"
  hdiutil detach "$mountpoint" -quiet
  mounted=""
  unzip -tq "$archive"
  ditto -x -k "$archive" "$tmp/zip-$arch"
  zip_app="$tmp/zip-$arch/MarkerNote.app"
  test -x "$zip_app/Contents/MacOS/MarkerNote"
  test -s "$zip_app/Contents/Resources/app.asar"
  cmp "$zip_app/Contents/Resources/app.asar" "$tmp/copied-$arch/MarkerNote.app/Contents/Resources/app.asar"
  cmp "$zip_app/Contents/MacOS/MarkerNote" "$tmp/copied-$arch/MarkerNote.app/Contents/MacOS/MarkerNote"
  echo "$arch DMG verification and copy, and ZIP extraction passed"
done
