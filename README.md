# MarkerNote

A small, offline video-note app that turns the **M** key into Premiere Pro markers through [Markerbox](https://markerbox.pro/).

For step-by-step instructions and screenshots, see the [English user manual](manual.md).

## Desktop app (no Python required)

Download a build from the GitHub Releases page. Windows has an installer and a portable `.exe`; macOS has a `.dmg` and `.zip`; Linux has an AppImage. The builds are currently unsigned: macOS and Windows may warn before opening them. The macOS build must be signed and notarized with an Apple Developer account to avoid Gatekeeper warnings. Linux AppImages may need executable permission and FUSE support.

The desktop app keeps project folders in `Documents/MarkerNote/output/`. It saves the selected video's **absolute local path** in `project.json` and `video.txt`, and opens it when you select the project. If it has moved or is inaccessible, choose **Relink**. The video itself is not copied or uploaded. These paths can reveal local folder names if you share a project folder; export JSON markers instead if that matters. Moving an existing project folder from the browser/server version to this location is possible, but older projects need to be relinked once. JSON import restores markers into an open project; it is not a complete project-folder migration.

Choose the light/dark theme and English, العربية, or Soomaali in the header. Preferences are saved locally on that device. Different browsers and the desktop app have separate settings and storage.

### Build from source

Node.js 22 and npm are needed to build, but **not** to run the packaged application:

```bash
npm ci
npm test
npm start
npm run dist -- --linux --publish never  # or --mac / --win on that operating system
```

GitHub Actions builds each OS on its own runner; downloadable artifacts are attached to the workflow run. A push commit containing `[draft-release]` also assembles a draft prerelease after all builds succeed; publish it only after testing on all platforms. Unsigned builds are for testing/distribution at the user's discretion. Playback depends on codecs available in Electron/Chromium, so not every video (especially H.265, MXF or MKV) will play on every platform. Convert to H.264 MP4 if needed.

## Browser quick start (project folders in `output/`)

Run the included server from this folder:

```bash
python3 server.py 8081
```

Then open **http://localhost:8081** in your browser.

- macOS/Linux: you can also run `./start-markernote.sh`
- Windows: double-click `start-markernote.bat`
- Python 3 is the only requirement. No packages to install.

Every video you review gets its own folder **inside `output/`**:

```text
MarkerNote/
├── index.html
├── server.py
└── output/
    ├── My Holiday Film/
    │   ├── project.json
    │   ├── markers.tsv
    │   └── video.txt
    └── Client Interview/
        ├── project.json
        ├── markers.tsv
        └── video.txt
```

Folders created next to `index.html` by older versions are moved into `output/` automatically when the server starts.

If you just open `index.html` directly, the app still works. Chrome/Edge will offer **Choose folder**; projects are then saved in an `output/` subfolder of whatever folder you pick. Other browsers use browser storage.

Your video is never uploaded anywhere, and video files are never copied into `output/`.

## Taking notes

1. Click **Open video** (or drop a video onto the window). This creates a **project** for that video and restores it automatically next time.
2. Click **Projects** and **Open** to restore a video. On the desktop, the original path is remembered. In supported browsers (typically Chrome/Edge in a secure context), a file handle is remembered, although the browser may ask for access again. If access is denied, the file moved, the browser cannot persist handles, or this is an older project, choose **Relink** and select the file once. The same video reopens its existing project without duplicates.
3. Watch normally. Useful keys:
   - **M** — pause and add a point note at the current frame
   - **B / N** — set the range start, then set the end and open the note window. End must be at least one selected-sequence frame after start.

   These keys keep working after you click a button, choose a speed from the menu or drag the volume — the control does not steal the next Space.
   - **Space / K** — play/pause; a single click on the video also toggles playback
   - **J / L** — back/forward by the seek jump (3 s by default)
   - **← / →** — step one frame when paused; while playing, seek by the configured jump (**Shift** = 1 s). Hold to repeat.
   - **, / .** — previous/next frame (pauses playback)
   - **↓ / ↑** — decrease/increase volume by 5% (hold to repeat; **Shift** = 1%)
   - **[ / ]** — slower/faster
   - **\\** — reset speed to 1×
   - **F** — real fullscreen (double-click the video also works). Only the video shows; the seek bar and buttons fade away while playing and return when you move the mouse or press a key. The note window still works in fullscreen.
3. Press **Enter** to save the note, **Shift+Enter** for a new line, **Esc** to cancel.
4. **Click** a marker to select/highlight it and jump to it. **Double-click** a marker to reopen the note editor. Markers also appear on the exact seek-bar track.
5. Notes, fps, start timecode, volume, speed and the current playhead are saved automatically in the project, inside its folder in `output/`. Use **Save** or **Ctrl/Cmd+S** to force a save, and **Projects** to rename/delete/re-link. Export a JSON backup to move work between browsers.

For a range, press B or **Set start**, move to the end and press N or **Set end**, then save the note. Playback can continue while selecting the range. Press B again to replace the pending start; **Clear range start** discards it. Cancel keeps the pending start; switching projects clears it. M remains a point marker. Edit saved start/end timecodes in the note window; clear the end for a point marker. Range boundaries use the selected sequence frame rate.

Small on-video overlays briefly show playback, speed, and volume changes, including in fullscreen.

The **Seek jump** setting controls how far J/L move and how far the left/right arrow keys move while playing. When paused, left/right step one frame using the selected sequence frame rate; if this differs from the video frame rate, or the video has a variable frame rate, the step may not match one source frame exactly. It defaults to **3 seconds** and can be set to 1, 2, 3, 5, 10, 15 or 30 seconds. Your choice is remembered.

To jump the playhead, **click the current timecode** at the left of the seek bar (just like Premiere), type a position and press **Enter**. It accepts a timecode (`01:02:03:04`), `H:MM:SS`, `M:SS` or plain seconds. **Esc** cancels and restores the live time. The **volume slider** and mute button are in the control row, and both are saved per project.

## Visual annotations and Premiere panel (experimental)

Press **A** or click **Annotate (A)** to pause and capture the current frame. Draw with the arrow, box or pen, choose a color, undo current strokes, and save the note. **M** remains text-only; **B/N** creates text-only ranges. Captured images are stored in the project and JSON backups, so files and browser storage can grow quickly. Existing strokes are flattened into the image; later edits can add strokes but cannot individually undo old ones. The image timestamp cannot be changed without making a new annotated marker. Captures use the frame the browser can decode, which may not correspond to a source frame in variable-frame-rate video.

The default export, **Premiere review package (.zip)**, includes markers, Markerbox TSV and PNG images only for annotated points. Other export formats remain available in the dropdown. Drag the divider between the frame and the marker fields to change their widths; it can also be adjusted with the keyboard and is remembered on this computer. Click the drawing color or an annotation layer’s color to open the same swatch palette on every platform; enter a hex value for a custom color. The experimental Premiere panels can import markers and display those images; the images are not native Program Monitor overlays. See [Premiere panel setup and limitations](premiere/README.md). Annotation import has been reported working in Premiere; compatibility across versions and systems still needs verification. Test on a duplicate sequence and keep the ZIP for reopening and sharing. The ZIP contains frame images and the video filename; share accordingly. Browser-only storage can fill up: use the desktop app or a project folder and keep JSON backups.

## Sending markers to Premiere Pro

Set **Sequence frame rate** to the fps of your Premiere sequence *before* exporting. If your clip starts at `01:00:00:00`, put that in **Sequence start timecode**. Otherwise times are measured from the start of the video file.

### Option A — Copy and paste (recommended)

1. Click **Copy for Markerbox**.
2. In Premiere Pro, open the Markerbox panel and its text-area import.
3. Paste and run the import.

The clipboard contains tab-separated columns in the order Markerbox documents. The second column is an absolute end time (equal to the start for a point marker), consistently across all rows:

```
time    end time    color (0–7)    type    name    comment
```

### Option B — CSV file

Choose **Premiere CSV — for Markerbox re-import** and click **Export**. In Markerbox, click **Re-import Adobe Premiere Pro markers**. This is the export intended for that feature; the **TSV** and **JSON** exports are not.

The file mirrors Premiere's own marker export: tab-separated UTF-16LE with a BOM and columns
`Marker Name`, `Description`, `In`, `Out`, `Duration`, `Marker Type`. It also handles non-ASCII text and flattens tabs/newlines so the columns cannot break.

**Important Mac caveat:** Markerbox's [development notes](https://markerbox.pro/development) say: "Due to Premiere's encoding, it may not be possible to re-import Premiere markers on a Mac." So on macOS the re-import feature itself may be unreliable, regardless of whether the CSV is valid.

A quick way to confirm the cause: in Premiere use **File → Export → Markers** to export a native marker file, then try re-importing *that* file in Markerbox. If it also fails, the problem is Markerbox/Premiere on your Mac, not MarkerNote. In that case use **Option A (copy/paste)** above, which does not depend on file parsing or encoding.

### If you see "cannot read the file (error code 3)"

This is a **known Markerbox/macOS file-picker issue**, not a malformed export. Markerbox's own [how-to page](https://markerbox.pro/howto) documents the fix.

**Easiest:** use **Option A** (copy/paste) above. No file is involved.

**Or use the built-in error-3 export:**

1. In the Markerbox panel in Premiere, open **Settings**, set `SETTINGS_MAC_ERROR3 = 1`, and save the settings.
2. In MarkerNote, choose **import.csv (Markerbox error-3 fix)** and click **Export**. The file must keep the exact name `import.csv`.
3. Move `import.csv` into your macOS **Documents** folder, or into `/Library/Application Support/Adobe/CEP/extensions/markerbox/`.
4. Back in Markerbox, click the **Import Adobe Premiere Pro markers** button. Markerbox searches those two folders and imports the first `import.csv` it finds.

### Convert an existing MarkerNote CSV into Markerbox paste format

Click **CSV → Markerbox paste…**, then choose a `.csv`, `.tsv` or `.txt` file made by MarkerNote (or paste its contents). The converter accepts:

- our Premiere CSV (UTF-16LE with BOM, tab-separated)
- our Markerbox TSV
- comma-separated CSV with quoted fields, including an optional Color column

Click **Convert**, then **Copy for Markerbox**. The output uses Markerbox's required order: `time, end time, color (0–7), type, name, comment`, with CRLF line endings. Paste it into Markerbox's text area on your Mac.

### Backup

**JSON backup** exports all markers plus video identity, project name and settings. Use **Import JSON** to restore or move to another browser.

## Notes and limitations

- The browser must be able to decode your file. H.264 MP4 and WebM are the safest; ProRes/DNxHD and some MKV files may not play. Convert to H.264 MP4 if a file won't load.
- Timecode supports 23.976, 24, 25, 29.97 (NDF and drop-frame), 30, 50, 59.94 (NDF and drop-frame) and 60 fps. Drop-frame timecodes use semicolons, e.g. `01:00:03;06`.
- Markerbox imports into the **active sequence**, so put the clip at the sequence start or include the clip's timeline offset in **Sequence start timecode** (e.g. `01:00:10:00`), or slide the imported markers afterwards.
