# MarkerNote Review — experimental Premiere panels

These are **development prototypes**, not signed installers. Extract the release ZIP to access the `cep` and `uxp` folders and this guide. They have automated tests with mocked Premiere APIs and have been reported to work for annotation import in a Premiere installation. Compatibility across Premiere releases, hosts, projects, and operating systems is not yet confirmed. Back up your project and test on a duplicate sequence first. They do not depend on Markerbox.

## Workflow

1. In MarkerNote, set the sequence frame rate and the timecode corresponding to the beginning of the review video, including any clip offset in the sequence.
2. Use **M** for a text-only point, **B/N** for a text-only range, or **A** for a point with a captured, annotated frame. Save the notes, then export **Premiere review package (.zip)**. Keep the ZIP for later use and for moving to another computer.
3. Open the matching Premiere panel below. Open your Premiere project and activate the correct sequence. In the panel use **Open review ZIP**, then choose **Import markers** from the **⋯** menu. The same menu also lets you open another package.
4. Click a note in the panel. Annotated notes display the image immediately. **Jump to marker** finds the linked marker in the active sequence and moves the playhead to its current position. Text-only notes display no image.

The panel checks the frame rate and converts the package's absolute frame numbers to positions relative to Premiere's sequence zero point. Make sure the review video corresponds to the right cut and clip position. Verify first, middle, and last markers including a range before relying on the result. Drop-frame, 23.976, 29.97, sequence offsets, and zero points especially require real-host verification.

The panel adds `[MarkerNote:<id>]` to each imported marker's comments to link it to the ZIP. Keep that tag intact. Re-importing skips markers with the tag, and markers at an occupied time are skipped to avoid overwriting an existing marker; skipped collisions cannot be jumped to unless separately linked. The panel does not sync edits back to MarkerNote. The image and title in the panel come from the original ZIP, while Jump uses the marker's current position. If the tag is deleted, the marker is deleted, or another sequence is active, jumping will fail. Reopen the ZIP when reopening the panel; the ZIP is not stored in your Premiere project. Multiple machines need a copy of the ZIP. Imported annotations remain images in the panel, not overlays in the Program Monitor or rendered video.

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
