# MarkerNote user manual

**Language: English**

MarkerNote lets you watch a video, add time-stamped notes, and send those notes to Premiere Pro as markers with Markerbox.

> The screenshots show the real MarkerNote interface with an illustrated sample video. They were taken in the browser version; the desktop app has the same main controls, but its save-location message can differ. The sample video is only for this guide and is not included with the app. Yellow numbered highlights identify the controls described beneath each image.

## 1. Start MarkerNote

### Desktop app — no Python required

1. Download the appropriate build from the project's [GitHub Releases page](https://github.com/vladamirjenibloson-hue/MarkerNote/releases). A draft release is visible only to people with access to the repository.
2. Open the downloaded app:
   - **Windows:** use the installer or the portable `.exe`.
   - **macOS:** open the `.dmg` or unzip the `.zip`, then open MarkerNote. Choose the build for Apple silicon (`arm64`) or Intel as appropriate.
   - **Linux:** make the `.AppImage` executable and open it. Some systems require FUSE to run AppImages.
3. If the build is unsigned, Windows or macOS may display a security warning. Only open a build from a source you trust.

### Browser version

If you use the source version instead, run `python3 server.py 8081` from the MarkerNote folder and open `http://localhost:8081`. Opening `index.html` directly is also possible, with browser storage or supported folder access. Python is **not** needed for the packaged desktop app.

## 2. Open a video

![MarkerNote's initial screen with Open video in the upper-right corner](docs/images/annotated/01-welcome.png)

1. Click **Open video** in the upper-right corner (**1** in the screenshot).
2. Select a video file on your computer. MarkerNote opens it and creates a project for your notes.
3. In the browser version, you can also drop a video onto the window. In the desktop app, use **Open video** to select it.

Your video is not uploaded or copied into the project folder. Playback support depends on the browser or desktop app and the video's codec. If a file will not play, try an H.264 MP4 or WebM.

## 3. Watch and move around the video

![Sample video open with numbered highlights on Play, the timeline, speed, volume, and Add note](docs/images/annotated/02-video-and-controls.png)

**In the screenshot:** **1** Play / pause · **2** Timeline · **3** Speed controls · **4** Volume slider · **5** Add note.

- Click **Play**, click the video, or press **Space** or **K** to play or pause.
- Click or drag the timeline below the video to move to a different point. The time display shows the current position and total duration.
- Press **Left / Right** to move one frame at a time while paused. While the video is playing, these keys jump backward or forward by the **Seek jump** setting; hold **Shift** for one-second jumps. Hold either key to repeat. Frame steps use the selected **Sequence frame rate**, so they may not match individual source frames if the video uses a different or variable frame rate.
- Press **Up / Down** to increase or decrease volume by 5%. Hold a key to repeat, or hold **Shift** for 1% steps. You can also use the volume slider.
- Press **[ / ]** or use the speed controls to change playback speed. Press **\\** to return to normal speed.
- Press **, / .** to step backward or forward one frame.
- Press **F** or double-click the video for fullscreen. Move the mouse or press a key to reveal the fullscreen controls.

Small overlays briefly show playback, volume, speed, and seek changes on the video.

### Jump to an exact time

Click the current timecode on the left of the timeline, type a position, and press **Enter**. You can use a timecode such as `00:01:23:04`, `H:MM:SS`, `M:SS`, or a number of seconds. Press **Esc** to cancel.

## 4. Add a note

![Add marker window with numbered highlights on the title, note, marker options, and Save marker button](docs/images/annotated/03-add-marker.png)

**In the screenshot:** **1** Title · **2** Note · **3** Color and type · **4** Save marker.

1. While watching, press **M** at the moment you want to mark. You can also click **Add note (M)**. The video pauses and the **Add marker** window opens at that time.
2. Optionally enter a short **Title**, then enter your **Note**. In the screenshot, the title is “Adjust the music” and the note is “Lower the music under the dialogue.”
3. Optionally choose a **Marker color** and **Marker type**.
4. Click **Save marker** or press **Enter**. Use **Shift+Enter** for a new line in the note, or **Esc** to cancel.

If **Resume playback after saving** is checked and the video was playing before you opened a new marker, playback resumes after saving.

### Annotate a point marker

Press **A** or click **Annotate (A)** to pause and capture the current frame. Choose **Arrow**, **Box**, or **Pen**, select a color, and draw on the snapshot. Use **Undo drawing** to undo strokes from the current editing session, then add the note and save it. Annotated markers are marked with ✎ in the list; **M** still makes a text-only marker. Previous saved strokes are flattened, so they cannot be individually undone when editing later. The annotated point's time is locked to its captured image; create a new annotated marker to capture a different frame.

To send the notes and pictures to the experimental Premiere panel, choose **Premiere review package (.zip)** under Export. It includes the markers, a Markerbox TSV fallback, and images only for annotated points. Images are private frame snapshots; the ZIP does not contain the video. See the [Premiere panel setup](premiere/README.md) for installation, limitations and the compatibility-testing warning. Browser storage can fill up quickly; save a JSON backup and consider the desktop app or a project folder.

### Mark a range

1. At the beginning of the section, press **B** or click **Set start (B)**. The selected start appears below the player; playback can continue.
2. Move to the end and press **N** or click **Set end (N)**. The end must be at least one sequence frame after the start.
3. Add a title and note, then save. The range appears as a colored span on the timeline and its start and end appear in the marker list.

Press B again to replace the pending start, or click **Clear range start** to discard it. Cancelling the note window keeps the start so you can try another end. A pending start is temporary and is cleared when switching projects. **M** still creates a point marker independently. To adjust a saved marker, choose **Edit** and change its start or optional end timecode; clear the end to make it a point marker.

The selected sequence frame rate determines the displayed and exported frame boundaries; variable-rate or mismatched source video may not align exactly with source frames. The screenshots above show an earlier layout without the range controls.

## 5. Review, edit, and delete markers

![Numbered highlights on a saved marker, Copy for Markerbox, export controls, and sequence settings](docs/images/annotated/04-saved-marker-and-export.png)

**In the screenshot:** **1** Saved marker · **2** Copy for Markerbox · **3** Export format and button · **4** Sequence frame rate and start timecode.

Your saved markers appear in the **Markers** list on the right and as small marks on the timeline.

- **Click** a marker to select it and jump to its time.
- **Double-click** a marker, or click **Edit**, to change it.
- Click **Delete** on a marker to remove that marker.
- Click **Clear** to remove all markers for the current video; confirm when prompted.

MarkerNote saves the project automatically. Click **Save** or press **Ctrl+S** (Windows/Linux) or **Cmd+S** (Mac) to force a save.

## 6. Reopen a project or relink its video

![Projects window with numbered highlights on Open, Relink, and Rename](docs/images/annotated/05-projects.png)

**In the screenshot:** **1** Open · **2** Relink · **3** Rename. The Delete button is immediately to the right of Rename.

1. Click **Projects** in the header.
2. Find your project and click **Open**, or click its name. The desktop app tries to open the original video path and restores the project's saved notes and settings.
3. If the video has moved, been deleted, or is inaccessible, choose **Relink** and select the video at its new location. Your saved markers remain in the project.
4. Use **Rename** to change the project name. **Delete** removes the project and its markers, but not the original video file.

In supported browsers, MarkerNote can remember a file handle, but the browser may request permission again. An older project, an unsupported browser, or a moved file may need to be relinked. The desktop app stores the original video path in the project folder; sharing that folder may reveal local folder names.

## 7. Send markers to Premiere Pro

MarkerNote creates data for **Markerbox**; it does not send markers directly to Premiere Pro. Before exporting, use the settings below the player:

1. Set **Sequence frame rate** to match your Premiere sequence.
2. Set **Sequence start timecode** to the correct start, such as `01:00:00:00`, if your sequence does not start at zero. Account for any additional clip offset in the sequence.

### Recommended: copy and paste

1. Click **Copy for Markerbox** in the lower-right panel. For ranges, the pasted rows include the start and end timecodes; point markers have matching start and end.
2. In Premiere Pro, open the Markerbox panel and its text-area import.
3. Paste the copied text and run the import in Markerbox.

### Alternative: export a file

Choose a format from the dropdown beside **Export**, then click **Export**:

- **Premiere CSV — for Markerbox re-import:** for Markerbox's Premiere marker re-import feature.
- **Markerbox paste file (.tsv):** a text file containing the paste-format rows.
- **JSON backup:** a portable backup of the markers and selected project settings. To restore it, open a video/project, click **Import JSON**, and select the backup. Importing replaces the current markers after confirmation; it does not recreate the whole project or move the video.

On macOS, Markerbox's Premiere CSV re-import can be unreliable. If it fails, try **Copy for Markerbox** and paste instead. The app's **Shortcuts & Markerbox export help** section contains more information, including the Markerbox error-3 workaround.

## 8. Change theme or language

![MarkerNote in the light theme with numbered highlights on the theme and language menus](docs/images/annotated/06-light-theme.png)

**In the screenshot:** **1** Theme menu · **2** Language menu.

Use the menus in the header to choose **Dark** or **Light** and select **English**, **العربية**, or **Soomaali**. Your choices are remembered locally. The desktop app and each browser keep their own preferences.

## 9. Where are my projects?

- **Desktop app:** `Documents/MarkerNote/output/`, with one folder per project. Each folder contains `project.json`, `markers.tsv`, and `video.txt`.
- **Browser with the included server:** the `output/` folder next to `server.py`.
- **Browser without the server:** in a chosen folder on supported browsers, or in browser storage. Browser storage can be lost if browser data is cleared, so export a JSON backup for important markers.

The desktop app remembers the video path; it does not copy the video into the project folder. Keep the original video and back up important project folders separately.

## Quick troubleshooting

| Problem | What to try |
| --- | --- |
| A project cannot find its video | Open **Projects**, choose **Relink**, and select the file at its new location. |
| The video opens but will not play | Try an H.264 MP4 or WebM; codec support varies by system. |
| Marker times do not match Premiere | Check the sequence frame rate, start timecode, and the clip's position in the sequence before exporting. |
| CSV re-import fails in Markerbox on a Mac | Try **Copy for Markerbox** and paste into its text area instead. |
| A desktop build displays a security warning | The test builds are unsigned; only open files from a source you trust. |

### Annotation layers (development version)

Press **A** to capture an annotated point. Choose a drawing-tool icon (hover for its name) and draw on the frame. Open the color dot for standard or custom colors. For text or number shapes, edit the drawing text in the selected layer. Use the zoom − / + controls to magnify the frame, then select the hand icon and drag to pan. Choose a drawing tool again to annotate the magnified area; Fit resets the view. Zoom changes only the editor view, not the saved image. Both marker dialogs can be resized using the corner or the plus/minus buttons. Each annotation receives a numbered badge. Select a layer to switch immediately to the move tool; drag on the frame to reposition it. Change its color, drawing text or layer note without an Apply button, or delete it. Layer notes appear as numbered lines in the marker comment and review ZIP. Use **Save marker** to commit the whole dialog; Cancel discards dialog changes. Newly created layers and the original frame are saved in the project and JSON backups; the review ZIP still contains a flattened PNG. Older annotations were saved as flattened images: their original drawings cannot be separated, although new editable layers can be added on top. Layered frames increase project size; retain backups and watch available storage.

Marker notes, including numbered layer notes, are exported as marker comments; an optional title becomes the marker name. Untitled markers receive a generic name. Previously imported markers are skipped on re-import, so their existing comments are not automatically replaced.

Marker titles, notes, and annotation text use automatic text direction: text beginning with Arabic displays right-to-left, while text beginning with English displays left-to-right. For mixed-language text, the first strong character determines the base direction. Timecodes remain left-to-right.
