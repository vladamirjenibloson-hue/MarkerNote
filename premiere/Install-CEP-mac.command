#!/bin/bash
# Installs the unsigned CEP panel for the current macOS user only.
set -u
src="$(cd "$(dirname "$0")" && pwd)/cep"
parent="$HOME/Library/Application Support/Adobe/CEP/extensions"
dest="$parent/MarkerNoteReview"
backup_root="$HOME/Library/Application Support/Adobe/MarkerNote-backups"
stage=""
cleanup() { if [ -n "$stage" ] && [ -d "$stage" ]; then rm -rf -- "$stage"; fi; }
trap cleanup EXIT

printf '\nMarkerNote CEP installer (macOS, current user)\n\n'
if [ "$(uname -s)" != Darwin ]; then echo 'This installer is for macOS only.'; exit 1; fi
if [ ! -f "$src/CSXS/manifest.xml" ]; then echo 'The cep folder is missing. Extract the entire ZIP first and keep this script beside the cep folder.'; exit 1; fi
printf '%s\n' 'Quit Premiere Pro completely before continuing.' \
  "This copies the CEP panel to: $dest" \
  'It enables PlayerDebugMode for Adobe CSXS 11 and 12 for this user.' \
  'This also allows OTHER unsigned CEP extensions to load, which reduces security.' \
  'Any existing MarkerNoteReview folder will be moved to a backup.'
printf '\nContinue? Type YES to install: '
IFS= read -r answer || exit 1
if [ "$answer" != YES ]; then echo 'Cancelled. No changes made.'; exit 0; fi

if [ -L "$dest" ]; then echo 'Installation stopped: the destination is a symbolic link. Resolve it manually first.'; exit 1; fi
mkdir -p "$parent" "$backup_root" || { echo 'Could not create the installation or backup directory.'; exit 1; }
stage=$(mktemp -d "$parent/.MarkerNoteReview-install.XXXXXXXX") || { echo 'Could not create a staging folder.'; exit 1; }
cp -R "$src/." "$stage/" || { echo 'Copy failed; the previous installation was not changed.'; exit 1; }
backup=""
if [ -e "$dest" ]; then
  backup=$(mktemp -d "$backup_root/MarkerNoteReview.XXXXXXXX") || { echo 'Could not create a backup folder.'; exit 1; }
  if ! mv "$dest" "$backup/MarkerNoteReview"; then echo 'Could not back up the existing installation.'; exit 1; fi
  echo "Previous installation backed up to: $backup/MarkerNoteReview"
fi
if ! mv "$stage" "$dest"; then
  echo 'Could not finish installation.'
  if [ -n "$backup" ]; then mv "$backup/MarkerNoteReview" "$dest" && echo 'Previous installation restored.' || echo "Restore your backup manually from $backup/MarkerNoteReview"; fi
  exit 1
fi
stage=""
for version in 11 12; do
  if ! defaults write "com.adobe.CSXS.$version" PlayerDebugMode -string 1; then
    echo "Panel copied, but enabling CSXS $version failed. Some debug settings may already have changed; see README.md."
    exit 1
  fi
done
printf '\nInstalled successfully. Open Premiere and choose Window > Extensions > MarkerNote Review.\n'
printf '%s\n' 'If the panel does not appear, restart the Mac or log out and back in. UXP installs separately.'
