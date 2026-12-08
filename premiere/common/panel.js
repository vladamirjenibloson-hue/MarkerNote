(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let review = null, selected = null, busy = false;
  const status = msg => { $('status').textContent = msg; };
  function base64(bytes) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      out += chars[n >> 18 & 63] + chars[n >> 12 & 63] + (i + 1 < bytes.length ? chars[n >> 6 & 63] : '=') + (i + 2 < bytes.length ? chars[n & 63] : '=');
    }
    return out;
  }
  function render() {
    $('list').textContent = ''; $('detail').hidden = !selected;
    if (!review) return;
    review.manifest.markers.forEach(m => {
      const button = document.createElement('button'); button.className = 'marker' + (m === selected ? ' selected' : '');
      button.textContent = (m.image ? '✎ ' : '') + m.timecode + '  ' + m.name;
      button.onclick = () => { selected = m; render(); }; $('list').appendChild(button);
    });
    if (selected) {
      $('title').textContent = selected.name; $('note').textContent = selected.comment;
      $('image').hidden = !selected.image; $('noImage').hidden = !!selected.image;
      $('image').src = selected.image ? 'data:image/png;base64,' + base64(review.files[selected.image]) : '';
    }
  }
  async function load(bytes) {
    const next = window.MarkerNoteReview.parse(bytes, window.MNZip);
    review = next; selected = null; $('import').disabled = false;
    $('summary').textContent = next.manifest.markers.length + ' markers · ' + next.manifest.fpsKey + ' fps · ' + next.manifest.video;
    status('Package loaded. Confirm the active sequence and matching frame rate before importing.'); render();
  }
  $('open').onclick = async () => {
    if (busy) return;
    try { const bytes = await window.MNHost.open(); if (bytes) await load(bytes); } catch (e) { status('Could not open package: ' + e.message); }
  };
  $('import').onclick = async () => {
    if (!review || busy) return; busy = true; $('import').disabled = true;
    try {
      status('Checking the active sequence…');
      const result = await window.MNHost.importMarkers(review.manifest, msg => status(msg));
      status(result + ' Save the Premiere project. Select a marker below to review it.');
    } catch (e) { status('Import stopped: ' + e.message + ' Some markers may already have been created; retry skips linked markers.'); }
    finally { busy = false; $('import').disabled = !review; }
  };
  $('jump').onclick = async () => {
    if (!selected) return;
    try { await window.MNHost.jump(selected); status('Jumped to the linked marker in the active sequence.'); }
    catch (e) { status('Could not jump: ' + e.message); }
  };
  window.MNLoadReview = load;
})();
