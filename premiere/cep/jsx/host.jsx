/* CEP bridge. JSON is not evaluated here; the panel constructs escaped literals. */
var MN_TICKS = 254016000000;
function MN_sequence() { return app.project && app.project.activeSequence; }
function MN_info() {
    var s = MN_sequence(); if (!s) return 'ERROR|Open a sequence in Premiere first.';
    return 'OK|' + s.sequenceID + '|' + s.zeroPoint + '|' + s.timebase;
}
function MN_find(s, tag) {
    var m = s.markers.getFirstMarker();
    while (m) { if (String(m.comments || '').indexOf(tag) >= 0) return m; m = s.markers.getNextMarker(m); }
    return null;
}
function MN_add(sequenceId, m, seconds, duration) {
    try {
        var s = MN_sequence(); if (!s || String(s.sequenceID) !== sequenceId) return 'ERROR|Active sequence changed.';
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
function MN_jump(id) {
    try {
        var s = MN_sequence(); if (!s) return 'ERROR|Open the sequence first.';
        var marker = MN_find(s, '[MarkerNote:' + id + ']');
        if (!marker) return 'ERROR|Linked marker not found in the active sequence. Import it first, or restore its MarkerNote ID in the comments.';
        return s.setPlayerPosition(marker.start.ticks) ? 'OK' : 'ERROR|Premiere could not move the playhead.';
    } catch (e) { return 'ERROR|' + String(e); }
}
