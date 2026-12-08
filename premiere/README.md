# MarkerNote Review — experimental Premiere panels

These are **development prototypes**, not signed installers. Extract the release ZIP to access the `cep` and `uxp` folders and this guide. They have automated tests with mocked Premiere APIs and have been reported to work for annotation import in a Premiere installation. Compatibility across Premiere releases, hosts, projects, and operating systems is not yet confirmed. Back up your project and test on a duplicate sequence first. They do not depend on Markerbox.

## Workflow

1. In MarkerNote, set the sequence frame rate and the timecode corresponding to the beginning of the review video, including any clip offset in the sequence.
2. Use **M** for a text-only point, **B/N** for a text-only range, or **A** for a point with a captured, annotated frame. Save the notes, then export **Premiere review package (.zip)**. Keep the ZIP for later use and for moving to another computer.
3. Open the matching Premiere panel below. Open your Premiere project and activate the correct sequence. In the panel use **Open review ZIP**, then choose **Import markers** from the **⋯** menu. The same menu also lets you open another package.
4. Click a note in the panel to jump to the linked marker in the active sequence. Annotated notes also display the image immediately; use **Hide annotated frame** / **Show annotated frame** to fold or unfold it. **Jump to marker** finds the linked marker in the active sequence. Text-only notes have no image placeholder.
5. Use the checkmark icon on a marker to mark it done or not done; the other icons edit, delete, and jump. Hover or focus an icon for its label. To delete a single linked marker or all done notes from the panel **and** the active Premiere sequence, first import the review to associate it with that project and sequence, then use **Delete marker** or **⋯ → Delete done notes** and confirm. Save a backup first and save the Premiere project afterwards. The panel checks the project and sequence and refuses to delete if a linked ID is missing or ambiguous. Bulk deletion can stop partway; check the status message.

The panel caches the review ZIP and local done/deleted state separately for each project and sequence on this machine. It restores the associated review when the panel reopens or the active sequence changes. The cache is stored in the extension’s local storage, not beside the Premiere project file. This is a convenience cache, not a backup: keep the original ZIP and Premiere project. The cache can be cleared by the host or when the plugin is removed, and is not shared across computers or between the CEP and UXP versions. Local deletions are not written back into the ZIP or the MarkerNote project. Premiere Undo or reopening an older project may restore markers without restoring them in the panel; reopen a fresh ZIP if necessary. Use **Add at playhead** to create a text-only point in the associated sequence and **Edit note** to change a linked marker’s title and comments. Edits replace the native marker comments (apart from the ID tag) and do not change the original ZIP or MarkerNote project. Panel-added notes and edits are retained only in the local cache; back up your Premiere project and ZIP. Real-host testing of these new actions is still required.

The panel checks the frame rate and converts the package's absolute frame numbers to positions relative to Premiere's sequence zero point. Make sure the review video corresponds to the right cut and clip position. Verify first, middle, and last markers including a range before relying on the result. Drop-frame, 23.976, 29.97, sequence offsets, and zero points especially require real-host verification.

The panel adds `[MarkerNote:<id>]` to each imported marker's comments to link it to the ZIP. Keep that tag intact. Re-importing skips markers with the tag, and markers at an occupied time are skipped to avoid overwriting an existing marker; skipped collisions cannot be jumped to unless separately linked. The panel does not sync edits back to MarkerNote. The image comes from the original ZIP, while locally edited titles and notes are cached in the panel and Jump uses the marker's current position. If the tag is deleted, the marker is deleted, or another sequence is active, jumping will fail. The ZIP and local progress are not stored in your Premiere project. Multiple machines need a copy of the ZIP. Imported annotations remain images in the panel, not overlays in the Program Monitor or rendered video.

## Premiere 2024 / early 2025: CEP

1. Close Premiere. Copy the whole `cep` directory to a folder named `MarkerNoteReview` under the user CEP extensions directory:
   - Windows: `%APPDATA%\Adobe\CEP\extensions\MarkerNoteReview`
   - macOS: `~/Library/Application Support/Adobe/CEP/extensions/MarkerNoteReview`
2. The prototype is unsigned. A development system must allow unsigned CEP extensions for the CSXS runtime used by the installed Premiere version. Adobe documents `PlayerDebugMode` settings and signing in its [CEP sample instructions](https://github.com/Adobe-CEP/Samples/blob/master/PProPanel/ReadMe.md). Enabling debug mode reduces extension security; use only trusted extensions and disable it again after testing.
3. Restart Premiere and open **Window → Extensions → MarkerNote Review** (the menu name may vary by Premiere version).

This panel requires Premiere 24.0+ and CSXS 11+. Verify the actual host and runtime; manifest version declarations are not proof of compatibility. A signed ZXP would be needed for normal distribution.

## Premiere 25.6 and newer: UXP

1. Install Adobe **UXP Developer Tool** (UDT), enable developer mode as prompted, and restart Premiere. See [Adobe's setup instructions](https://developer.adobe.com/premiere-pro/uxp/plugins/).
2. In UDT choose **Add Plugin** and select `uxp/manifest.json`. With Premiere open, load the plugin; then open **Window → UXP Plugins → MarkerNote Review**.
3. To distribute normally, the plugin needs a valid distribution ID, packaging/signing and real-host testing. This repository contains source, not a signed CCX.

Use only one of the CEP or UXP panels at a time. Both use the same review package. Source files in `common/` are copied into each panel for self-contained deployment; keep those copies in sync when editing. The bundled fflate library and its MIT license are included in each panel.

## ZIP v1 format

`manifest.json` contains format/version, sequence fps, project/video labels and a list of markers. Each marker carries a stable ID, name, comment, color, type, absolute sequence `startFrame` and `endFrame`, displayed timecode and either a relative PNG path or null. `markers.tsv` is the independent Markerbox copy/paste fallback. Only annotated points have images under `images/`. Video and local paths are not included, but the video filename and captured frames may be sensitive. ZIP validation limits uncompressed contents to 100 MB; do not open untrusted review files.

The comment tag is required by the current panels to find the same linked marker after it moves and to avoid editing or deleting an unrelated marker. CEP exposes a native marker GUID and UXP documents one from Premiere 26.3 onward, so a future GUID-to-review mapping could avoid visible tags on those hosts. Earlier UXP versions do not expose that GUID; a tag-free fallback based on time or name would be less reliable. Such a change needs migration and real-host testing.
