/* CEP bridge. JSON is not evaluated here; the panel constructs escaped literals. */
var MN_TICKS = 254016000000;
function MN_sequence() { return app.project && app.project.activeSequence; }
function MN_info() {
    var s = MN_sequence(); if (!s) return 'ERROR|Open a sequence in Premiere first.';
    if (!app.project.documentID) return 'ERROR|Open a saved project first.';
    return 'OK|' + s.sequenceID + '|' + s.zeroPoint + '|' + s.timebase + '|' + app.project.documentID;
}
function MN_find(s, tag) {
    var m = s.markers.getFirstMarker();
    while (m) { if (String(m.comments || '').indexOf(tag) >= 0) return m; m = s.markers.getNextMarker(m); }
    return null;
}
function MN_add(sequenceId, m, seconds, duration, projectId) {
    try {
        var s = MN_sequence(); if (!s || String(s.sequenceID) !== sequenceId || (projectId && String(app.project.documentID) !== projectId)) return 'ERROR|Active project or sequence changed.';
        var tag = '[MarkerNote:' + m.id + ']'; if (MN_find(s, tag)) return 'SKIP';
        // Premiere may reuse a marker at the same position. Do not overwrite it.
        var existing = s.markers.getFirstMarker();
        while (existing) { if (Math.abs(existing.start.seconds - seconds) < 0.000001) return 'COLLISION'; existing = s.markers.getNextMarker(existing); }
        var marker = s.markers.createMarker(seconds); if (!marker) return 'ERROR|Premiere did not create the marker.';
        marker.name = m.name; marker.comments = m.comment + (m.comment ? '\n' : '') + tag;
        if (duration > 0) marker.end = seconds + duration;
        marker.setColorByIndex(m.color);
        if (m.type === 'Chapter') marker.setTypeAsChapter();
        else if (m.type === 'Segmentation') marker.setTypeAsSegmentation();
        else if (m.type === 'Web Link') marker.setTypeAsWebLink();
        else marker.setTypeAsComment();
        return 'OK';
    } catch (e) { return 'ERROR|' + String(e); }
}
function MN_jump(id, projectId, sequenceId) {
    try {
        var s = MN_sequence(); if (!s) return 'ERROR|Open the sequence first.';
        if (projectId && (String(app.project.documentID) !== projectId || String(s.sequenceID) !== sequenceId)) return 'ERROR|Active project or sequence changed.';
        var marker = MN_find(s, '[MarkerNote:' + id + ']');
        if (!marker) return 'ERROR|Linked marker not found in the active sequence. Import it first, or restore its MarkerNote ID in the comments.';
        return s.setPlayerPosition(marker.start.ticks) ? 'OK' : 'ERROR|Premiere could not move the playhead.';
    } catch (e) { return 'ERROR|' + String(e); }
}
function MN_context() {
    var s = MN_sequence(); if (!s || !app.project.documentID) return 'ERROR|Open a saved project and sequence first.';
    return 'OK|' + app.project.documentID + '|' + s.sequenceID;
}
// Check every candidate before overwrite. Deletion still re-checks each marker.
function MN_inspect(projectId, sequenceId, ids) {
    try {
        var s = MN_sequence();
        if (!s || String(app.project.documentID) !== projectId || String(s.sequenceID) !== sequenceId) return 'ERROR|Active project or sequence changed.';
        var counts = [], i, marker = s.markers.getFirstMarker();
        for (i = 0; i < ids.length; i++) counts[i] = 0;
        while (marker) {
            var comments = String(marker.comments || '');
            for (i = 0; i < ids.length; i++) if (comments.indexOf('[MarkerNote:' + ids[i] + ']') >= 0) counts[i]++;
            marker = s.markers.getNextMarker(marker);
        }
        return 'OK|' + counts.join(',');
    } catch (e) { return 'ERROR|' + String(e); }
}
function MN_delete(projectId, sequenceId, id) {
    try {
        var s = MN_sequence();
        if (!s || String(app.project.documentID) !== projectId || String(s.sequenceID) !== sequenceId) return 'ERROR|Active project or sequence changed.';
        var tag = '[MarkerNote:' + id + ']', found = null, count = 0, m = s.markers.getFirstMarker();
        while (m) { if (String(m.comments || '').indexOf(tag) >= 0) { found = m; count++; } m = s.markers.getNextMarker(m); }
        if (count !== 1) return 'ERROR|Expected exactly one linked marker; found ' + count + '. Nothing deleted.';
        s.markers.deleteMarker(found);
        if (MN_find(s, tag)) return 'ERROR|Premiere did not remove the marker.';
        return 'OK';
    } catch (e) { return 'ERROR|' + String(e); }
}
function MN_update(projectId, sequenceId, id, name, comment) {
    try {
        var s = MN_sequence();
        if (!s || String(app.project.documentID) !== projectId || String(s.sequenceID) !== sequenceId) return 'ERROR|Active project or sequence changed.';
        var tag = '[MarkerNote:' + id + ']', found = null, count = 0, m = s.markers.getFirstMarker();
        while (m) { if (String(m.comments || '').indexOf(tag) >= 0) { found = m; count++; } m = s.markers.getNextMarker(m); }
        if (count !== 1) return 'ERROR|Expected exactly one linked marker; found ' + count + '.';
        found.name = name; found.comments = comment + (comment ? '\n' : '') + tag;
        return 'OK';
    } catch (e) { return 'ERROR|' + String(e); }
}
function MN_add_at_playhead(projectId, sequenceId, m, fpsExpected) {
    try {
        var s = MN_sequence();
        if (!s || String(app.project.documentID) !== projectId || String(s.sequenceID) !== sequenceId) return 'ERROR|Active project or sequence changed.';
        var fps = MN_TICKS / Number(s.timebase), zero = Number(s.zeroPoint) / MN_TICKS, seconds = Number(s.getPlayerPosition().seconds);
        if (!isFinite(fps) || !isFinite(zero) || !isFinite(seconds) || seconds < 0 || Math.abs(fps - fpsExpected) > 0.001) return 'ERROR|Invalid playhead or sequence frame rate mismatch.';
        var frame = Math.round((seconds + zero) * fpsExpected);
        if (frame < 0 || frame > 100000000) return 'ERROR|Playhead is outside supported range.';
        var result = MN_add(sequenceId, m, seconds, 0, projectId);
        if (result !== 'OK') return result === 'COLLISION' ? 'ERROR|A marker already exists at the playhead.' : 'ERROR|Could not create marker: ' + result;
        return 'OK|' + frame;
    } catch (e) { return 'ERROR|' + String(e); }
}
