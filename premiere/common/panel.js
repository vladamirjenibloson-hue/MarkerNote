(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const colors = ['#61c070', '#e86868', '#b988e0', '#e89d5d', '#e4c95c', '#e2e2e2', '#6a9df0', '#6ecad2'];
  let review = null, selected = null, busy = false, bytesForCache = null, state = null, imageFolded = false, cacheQueue = Promise.resolve(), loadingGeneration = 0, formMode = null, formItem = null;
  function fingerprint(bytes) { const a = new Uint8Array(bytes); let h = 2166136261; for (let i = 0; i < a.length; i++) { h ^= a[i]; h = Math.imul(h, 16777619); } return a.length + ':' + (h >>> 0); }
  function persist() {
    if (!window.MNHost.saveCache || !bytesForCache) return;
    const snapshot = JSON.parse(JSON.stringify(state)), data = bytesForCache;
    cacheQueue = cacheQueue.catch(() => {}).then(() => window.MNHost.saveCache({ bytes: data, state: snapshot })).catch(e => status('Could not save panel memory: ' + e.message));
  }
  function visibleMarkers() { return review.manifest.markers.filter(m => !state.deleted[m.id]); }
  function updateActions() { $('deleteDone').disabled = !review || !state.binding || !visibleMarkers().some(m => state.done[m.id]); $('addMarker').disabled = !review || !state.binding; }
  const status = msg => { $('status').textContent = msg; };
  function menu(open) { $('actionMenu').hidden = !open; $('menuToggle').setAttribute('aria-expanded', open ? 'true' : 'false'); }
  $('menuToggle').onclick = () => menu($('actionMenu').hidden);
  document.addEventListener('click', e => { if (!$('actionMenu').hidden && !$('menuToggle').contains(e.target) && !$('actionMenu').contains(e.target)) menu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('actionMenu').hidden) { menu(false); $('menuToggle').focus(); } });
  function base64(bytes) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      out += chars[n >> 18 & 63] + chars[n >> 12 & 63] + (i + 1 < bytes.length ? chars[n >> 6 & 63] : '=') + (i + 2 < bytes.length ? chars[n & 63] : '=');
    }
    return out;
  }
  function node(tag, className, text) { const el = document.createElement(tag); el.className = className; if (text != null) el.textContent = text; return el; }
  function render() {
    const list = $('list'), scrollTop = list.scrollTop; list.textContent = '';
    $('detail').hidden = !selected; $('previewEmpty').hidden = !!selected;
    if (!review) return;
    const query = $('search').value.trim().toLowerCase();
    const visible = visibleMarkers().filter(m => !query || [m.name, m.comment, m.timecode].some(value => String(value || '').toLowerCase().includes(query)));
    $('markerCount').textContent = String(visible.length);
    $('summary').textContent = visibleMarkers().length + ' markers · ' + (review.manifest.fpsKey || review.manifest.fps) + ' fps';
    $('noResults').hidden = visible.length > 0;
    visible.forEach(m => {
      const button = node('button', 'marker' + (m === selected ? ' selected' : '') + (state.done[m.id] ? ' done' : '')); button.type = 'button';
      button.setAttribute('aria-pressed', m === selected ? 'true' : 'false');
      const dot = node('span', 'marker-dot'); dot.style.backgroundColor = colors[m.color] || colors[0]; dot.setAttribute('aria-hidden', 'true');
      const body = node('span', 'marker-body'), top = node('span', 'marker-top');
      top.appendChild(node('span', 'marker-time', m.timecode));
      if (state.done[m.id]) top.appendChild(node('span', 'marker-done', '✓ DONE'));
      if (m.endFrame > m.startFrame) top.appendChild(node('span', 'marker-kind', 'RANGE'));
      body.appendChild(top); body.appendChild(node('span', 'marker-name', m.name));
      if (m.comment) body.appendChild(node('span', 'marker-comment', m.comment));
      button.appendChild(dot); button.appendChild(body);
      if (m.image) { const icon = node('span', 'marker-image-icon', '▧'); icon.title = 'Annotated frame'; icon.setAttribute('aria-label', 'Annotated frame'); button.appendChild(icon); }
      button.onclick = () => { selected = m; imageFolded = false; $('markerForm').hidden = true; formMode = null; formItem = null; render(); const active = list.querySelector('.marker.selected'); if (active) active.focus(); }; list.appendChild(button);
    });
    list.scrollTop = scrollTop;
    if (selected) {
      $('title').textContent = selected.name; $('note').textContent = selected.comment;
      $('note').hidden = !selected.comment;
      $('detailTime').textContent = selected.timecode;
      $('foldImage').hidden = !selected.image; $('foldImage').textContent = imageFolded ? 'Show annotated frame ▾' : 'Hide annotated frame ▴'; $('foldImage').setAttribute('aria-expanded', String(!imageFolded));
      $('imageFrame').hidden = !selected.image || imageFolded; $('image').hidden = !selected.image || imageFolded; $('noImage').hidden = !!selected.image;
      $('done').textContent = state.done[selected.id] ? 'Mark not done' : 'Mark done'; $('deleteOne').disabled = !state.binding; $('editMarker').disabled = !state.binding;
      $('image').src = selected.image ? 'data:image/png;base64,' + base64(review.files[selected.image]) : '';
    }
    updateActions();
  }
  async function load(bytes, saved) {
    const next = window.MarkerNoteReview.parse(bytes, window.MNZip);
    const key = fingerprint(bytes);
    state = saved && saved.key === key ? saved : { key, done: {}, deleted: {}, binding: null };
    if (!state.done || !state.deleted) state = { key, done: {}, deleted: {}, binding: null };
    state.added = Array.isArray(state.added) ? state.added : []; state.edits = state.edits || {};
    const known = new Set(next.manifest.markers.map(m => m.id));
    state.added.forEach(m => { if (m && typeof m.id === 'string' && !known.has(m.id) && Number.isSafeInteger(m.startFrame) && m.startFrame >= 0 && typeof m.name === 'string' && typeof m.comment === 'string') { next.manifest.markers.push(m); known.add(m.id); } });
    next.manifest.markers.forEach(m => { const edit = state.edits[m.id]; if (edit && typeof edit.name === 'string' && typeof edit.comment === 'string') { m.name = edit.name; m.comment = edit.comment; } });
    bytesForCache = new Uint8Array(bytes).slice().buffer;
    review = next; selected = null; imageFolded = false; $('search').value = ''; $('import').disabled = false;
    $('markerForm').hidden = true; formMode = null;
    $('emptyState').hidden = true; $('reviewWorkspace').hidden = false;
    $('reviewName').textContent = next.manifest.video || next.manifest.project || 'Untitled review';
    $('summary').textContent = next.manifest.markers.length + ' markers · ' + next.manifest.fpsKey + ' fps';
    status('Review loaded. Check the active sequence and frame rate before importing.'); render(); persist();
  }
  async function openPackage() {
    if (busy) return;
    menu(false);
    const generation = ++loadingGeneration;
    try { const bytes = await window.MNHost.open(); if (bytes && generation === loadingGeneration) await load(bytes, state); } catch (e) { status('Could not open package: ' + e.message); }
  }
  $('open').onclick = openPackage; $('openEmpty').onclick = openPackage;
  $('search').addEventListener('input', render);
  $('import').onclick = async () => {
    if (!review || busy) return; menu(false); busy = true; $('import').disabled = true;
    try {
      status('Checking the active sequence…');
      const binding = window.MNHost.context ? await window.MNHost.context() : null;
      const filtered = Object.assign({}, review.manifest, { markers: visibleMarkers() });
      const result = await window.MNHost.importMarkers(filtered, msg => status(msg));
      if (binding && window.MNHost.context) { const now = await window.MNHost.context(); if (now.project !== binding.project || now.sequence !== binding.sequence) throw Error('Active project or sequence changed.'); state.binding = binding; persist(); }
      updateActions(); status(result + ' Save the Premiere project.');
    } catch (e) { status('Import stopped: ' + e.message + ' Some markers may already have been created; retry skips linked markers.'); }
    finally { busy = false; $('import').disabled = !review; }
  };
  function frameTimecode(frame, manifest) {
    const nominal = Math.round(manifest.fps), drop = /df$/i.test(manifest.fpsKey || ''), pad = n => String(n).padStart(2, '0');
    if (drop && (nominal === 30 || nominal === 60)) {
      const df = nominal === 60 ? 4 : 2, perMinute = nominal * 60 - df, perTen = nominal * 600 - df * 9;
      frame %= perTen * 6 * 24; const blocks = Math.floor(frame / perTen), rem = frame % perTen;
      frame += df * 9 * blocks + (rem < nominal * 60 ? 0 : df * (Math.floor((rem - nominal * 60) / perMinute) + 1));
    }
    const f = frame % nominal, sec = Math.floor(frame / nominal), h = Math.floor(sec / 3600) % 24, m = Math.floor(sec / 60) % 60;
    return pad(h) + ':' + pad(m) + ':' + pad(sec % 60) + (drop ? ';' : ':') + pad(f);
  }
  function showForm(mode) {
    if (!state || !state.binding || busy) return;
    formMode = mode; formItem = mode === 'edit' ? selected : null; $('formHeading').textContent = mode === 'add' ? 'ADD MARKER AT PLAYHEAD' : 'EDIT LINKED MARKER';
    $('formName').value = mode === 'edit' ? selected.name : ''; $('formComment').value = mode === 'edit' ? selected.comment : '';
    $('markerForm').hidden = false; $('formName').focus();
  }
  $('addMarker').onclick = () => showForm('add');
  $('editMarker').onclick = () => { if (selected) showForm('edit'); };
  $('formCancel').onclick = () => { $('markerForm').hidden = true; formMode = null; formItem = null; };
  $('markerForm').onsubmit = async event => {
    event.preventDefault(); if (busy || !review || !state.binding || !formMode) return;
    const name = $('formName').value.trim(), comment = $('formComment').value.trim(), mode = formMode, item = formItem;
    if (!name) { status('Enter a title for the marker.'); return; }
    if (mode === 'edit' && !window.confirm('Update this linked Premiere marker’s title and comments? This replaces its current comments.')) return;
    busy = true; $('formSave').disabled = true;
    try {
      if (mode === 'edit') {
        await window.MNHost.updateMarker(state.binding, item, name, comment); item.name = name; item.comment = comment; state.edits[item.id] = { name, comment };
      } else {
        const added = { id: 'panel-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12), name, comment, color: 0, type: 'Comment', image: null };
        const frame = await window.MNHost.addAtPlayhead(state.binding, added, review.manifest.fps);
        if (!Number.isSafeInteger(frame) || frame < 0) throw Error('Premiere returned an invalid position. Check the sequence for a newly created marker.');
        added.startFrame = added.endFrame = frame; added.timecode = frameTimecode(frame, review.manifest);
        state.added.push(added); review.manifest.markers.push(added); review.manifest.markers.sort((a,b) => a.startFrame - b.startFrame); selected = added;
      }
      $('markerForm').hidden = true; formMode = null; formItem = null; persist(); render(); status('Marker saved in Premiere. Save the project.');
    } catch (e) { status('Could not save marker: ' + e.message); }
    finally { busy = false; $('formSave').disabled = false; }
  };
  $('foldImage').onclick = () => { imageFolded = !imageFolded; render(); };
  $('done').onclick = () => { if (!selected || busy) return; state.done[selected.id] = !state.done[selected.id]; persist(); render(); };
  async function deleteMarkers(targets) {
    menu(false); if (!review || busy || !state.binding || !targets.length) return;
    if (!window.confirm('Delete ' + targets.length + ' note(s) and their linked markers from the active Premiere sequence? This cannot be undone in the panel. Save a project backup first.')) return;
    busy = true; let removed = 0;
    try {
      for (const item of targets) {
        await window.MNHost.deleteMarker(state.binding, item);
        state.deleted[item.id] = true; delete state.done[item.id]; removed++; if (selected === item) selected = null;
        persist(); render();
      }
      status('Deleted ' + removed + ' linked marker(s). Save the Premiere project.');
    } catch (e) { status('Stopped after deleting ' + removed + ': ' + e.message + ' Save the project and check the remaining markers.'); }
    finally { busy = false; updateActions(); }
  }
  $('deleteDone').onclick = () => deleteMarkers(visibleMarkers().filter(m => state.done[m.id]));
  $('deleteOne').onclick = () => { if (selected) deleteMarkers([selected]); };
  $('jump').onclick = async () => {
    if (!selected) return;
    try { await window.MNHost.jump(selected); status('Jumped to the linked marker in the active sequence.'); }
    catch (e) { status('Could not jump: ' + e.message); }
  };
  window.MNLoadReview = load;
  if (window.MNHost.loadCache) {
    const generation = loadingGeneration;
    window.MNHost.loadCache().then(saved => { if (saved && saved.bytes && generation === loadingGeneration) return load(saved.bytes, saved.state); }).catch(e => status('Could not restore the last review: ' + e.message));
  }
})();
