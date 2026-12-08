(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const colors = ['#61c070', '#e86868', '#b988e0', '#e89d5d', '#e4c95c', '#e2e2e2', '#6a9df0', '#6ecad2'];
  let review = null, selected = null, busy = false, bytesForCache = null, state = null, imageFolded = false, cacheQueue = Promise.resolve(), loadingGeneration = 0, formMode = null, formItem = null, activeBinding = null, syncing = false, jumpQueue = Promise.resolve(), jumpRequest = 0, statusVersion = 0;
  function fingerprint(bytes) { const a = new Uint8Array(bytes); let h = 2166136261; for (let i = 0; i < a.length; i++) { h ^= a[i]; h = Math.imul(h, 16777619); } return a.length + ':' + (h >>> 0); }
  function persist() {
    if (!window.MNHost.saveCache || !bytesForCache) return;
    const snapshot = JSON.parse(JSON.stringify(state)), data = bytesForCache;
    cacheQueue = cacheQueue.catch(() => {}).then(() => window.MNHost.saveCache({ bytes: data, state: snapshot })).catch(e => status('Could not save panel memory: ' + e.message));
  }
  function visibleMarkers() { return review.manifest.markers.filter(m => !state.deleted[m.id]); }
  function updateActions() { $('deleteDone').disabled = !review || !state.binding || !visibleMarkers().some(m => state.done[m.id]); $('addMarker').disabled = !review || !state.binding; }
  const status = msg => { statusVersion++; $('status').textContent = msg; };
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
  function hideTooltip() { $('iconTooltip').hidden = true; }
  function attachTooltip(button, label) {
    function show() {
      const tip = $('iconTooltip'), rect = button.getBoundingClientRect(); tip.textContent = label; tip.hidden = false;
      const width = tip.offsetWidth || 100, height = tip.offsetHeight || 24;
      tip.style.left = Math.max(4, Math.min(window.innerWidth - width - 4, rect.left + rect.width / 2 - width / 2)) + 'px';
      tip.style.top = (rect.top >= height + 6 ? rect.top - height - 5 : rect.bottom + 5) + 'px';
    }
    button.addEventListener('mouseenter', show); button.addEventListener('mouseleave', hideTooltip);
    button.addEventListener('focus', show); button.addEventListener('blur', hideTooltip);
  }
  $('list').addEventListener('scroll', hideTooltip);
  attachTooltip($('menuToggle'), 'Review actions');
  function node(tag, className, text) { const el = document.createElement(tag); el.className = className; if (text != null) el.textContent = text; return el; }
  function render() {
    const list = $('list'), scrollTop = list.scrollTop; hideTooltip(); list.textContent = '';
    $('detail').hidden = !selected; $('previewEmpty').hidden = !!selected;
    if (!review) return;
    const query = $('search').value.trim().toLowerCase();
    const visible = visibleMarkers().filter(m => !query || [m.name, m.comment, m.timecode].some(value => String(value || '').toLowerCase().includes(query)));
    $('markerCount').textContent = String(visible.length);
    $('summary').textContent = visibleMarkers().length + ' markers · ' + (review.manifest.fpsKey || review.manifest.fps) + ' fps';
    $('noResults').hidden = visible.length > 0;
    visible.forEach(m => {
      const row = node('div', 'marker' + (m === selected ? ' selected' : '') + (state.done[m.id] ? ' done' : ''));
      const button = node('button', 'marker-main'); button.type = 'button'; button.setAttribute('aria-pressed', m === selected ? 'true' : 'false');
      const dot = node('span', 'marker-dot'); dot.style.backgroundColor = colors[m.color] || colors[0]; dot.setAttribute('aria-hidden', 'true');
      const body = node('span', 'marker-body'), top = node('span', 'marker-top');
      top.appendChild(node('span', 'marker-time', m.timecode));
      if (state.done[m.id]) top.appendChild(node('span', 'marker-done', '✓ DONE'));
      if (m.endFrame > m.startFrame) top.appendChild(node('span', 'marker-kind', 'RANGE'));
      body.appendChild(top); const name = node('span', 'marker-name', m.name); name.dir = 'auto'; body.appendChild(name);
      if (m.comment) { const comment = node('span', 'marker-comment', m.comment); comment.dir = 'auto'; body.appendChild(comment); }
      button.appendChild(dot); button.appendChild(body);
      if (m.image) { const icon = node('span', 'marker-image-icon', '▧'); icon.title = 'Annotated frame'; icon.setAttribute('aria-label', 'Annotated frame'); button.appendChild(icon); }
      function select(focus) { selected = m; imageFolded = false; $('markerForm').hidden = true; formMode = null; formItem = null; render(); if (focus) { const active = list.querySelector('.marker.selected .marker-main'); if (active) active.focus(); } }
      button.onclick = () => { select(true); jumpTo(m); }; row.onclick = event => { if (event.target === row) { select(true); jumpTo(m); } }; row.appendChild(button);
      const actions = node('div', 'marker-actions');
      function action(name, glyph, label, handler, disabled) {
        const b = node('button', 'marker-action' + (name === 'done' && state.done[m.id] ? ' is-done' : ''), glyph);
        b.type = 'button'; b.dataset.action = name; b.title = label; b.setAttribute('aria-label', label + ': ' + m.name); b.setAttribute('aria-disabled', String(!!disabled)); attachTooltip(b, disabled ? label + ' · import first' : label);
        b.onclick = e => { e.stopPropagation(); if (disabled) { status('Import this review into the active sequence first.'); return; } select(false); handler(m); }; actions.appendChild(b);
      }
      action('edit', '✎', 'Edit note', () => showForm('edit'), !state.binding);
      action('done', state.done[m.id] ? '↶' : '✓', state.done[m.id] ? 'Mark not done' : 'Mark done', toggleDone, false);
      action('delete', '×', 'Delete marker', item => deleteMarkers([item]), !state.binding);
      action('jump', '↗', 'Jump to marker', jumpTo, !state.binding);
      row.appendChild(actions); list.appendChild(row);
    });
    list.scrollTop = scrollTop;
    if (selected) {
      $('title').textContent = selected.name; $('note').textContent = selected.comment;
      $('note').hidden = !selected.comment;
      $('detailTime').textContent = selected.timecode;
      $('foldImage').hidden = !selected.image; $('foldImage').textContent = imageFolded ? 'Show annotated frame ▾' : 'Hide annotated frame ▴'; $('foldImage').setAttribute('aria-expanded', String(!imageFolded));
      $('imageFrame').hidden = !selected.image || imageFolded; $('image').hidden = !selected.image || imageFolded;
      $('image').src = selected.image ? 'data:image/png;base64,' + base64(review.files[selected.image]) : '';
    }
    updateActions();
  }
  async function load(bytes, saved) {
    const next = window.MarkerNoteReview.parse(bytes, window.MNZip);
    const key = fingerprint(bytes);
    const savedBinding = saved && (saved.binding || saved.cacheBinding);
    const sameBinding = !savedBinding || !activeBinding || (savedBinding.project === activeBinding.project && savedBinding.sequence === activeBinding.sequence);
    state = saved && saved.key === key && sameBinding ? saved : { key, done: {}, deleted: {}, binding: null };
    if (!state.done || !state.deleted) state = { key, done: {}, deleted: {}, binding: null };
    state.cacheBinding = state.binding || activeBinding || state.cacheBinding || null;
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
  // A user-selected ZIP is imported immediately. Cached restores call load()
  // directly and must never mutate a sequence on startup or context changes.
  async function runImport(expected) {
    status('Checking the active sequence…');
    if (!window.MNHost.context) throw Error('Cannot identify the active project and sequence safely.');
    const binding = await window.MNHost.context();
    if (!binding || !binding.project || !binding.sequence) throw Error('Open a saved project and an active sequence first.');
    if (expected && (expected.project !== binding.project || expected.sequence !== binding.sequence)) throw Error('Active project or sequence changed.');
    if (state.binding && (state.binding.project !== binding.project || state.binding.sequence !== binding.sequence)) throw Error('Active project or sequence changed.');
    const filtered = Object.assign({}, review.manifest, { markers: visibleMarkers() });
    const result = await window.MNHost.importMarkers(filtered, msg => status(msg), binding);
    const now = await window.MNHost.context();
    if (!now || now.project !== binding.project || now.sequence !== binding.sequence) throw Error('Active project or sequence changed.');
    state.binding = binding; state.cacheBinding = binding; persist(); render(); status(result + ' Save the Premiere project.');
  }
  async function openPackage() {
    if (busy) return;
    menu(false); busy = true; $('import').disabled = true;
    const generation = ++loadingGeneration;
    try {
      const bytes = await window.MNHost.open();
      if (!bytes || generation !== loadingGeneration) return;
      let binding = null, contextError = null;
      try { binding = window.MNHost.context ? await window.MNHost.context() : null; } catch (e) { contextError = e; }
      if (generation !== loadingGeneration) return;
      activeBinding = binding;
      await load(bytes, binding ? state : null);
      $('import').disabled = true;
      if (!binding || !binding.project || !binding.sequence) { status('Review loaded, but markers were not imported. Open a saved project and active sequence, then choose Import markers. ' + (contextError ? contextError.message : '')); return; }
      try { await runImport(binding); }
      catch (e) { status('Review loaded, but import stopped: ' + e.message + ' Some markers may already have been created; retry skips linked markers.'); }
    } catch (e) { status('Could not open package: ' + e.message); }
    finally { busy = false; $('import').disabled = !review; }
  }
  $('open').onclick = openPackage; $('openEmpty').onclick = openPackage;
  $('search').addEventListener('input', render);
  $('import').onclick = async () => {
    if (!review || busy) return; menu(false); busy = true; $('import').disabled = true;
    try { await runImport(); }
    catch (e) { status('Import stopped: ' + e.message + ' Some markers may already have been created; retry skips linked markers.'); }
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
  async function requireBinding() {
    if (!state || !state.binding) throw Error('Import this review into the active sequence first.');
    if (window.MNHost.context) { const now = await window.MNHost.context(); if (now.project !== state.binding.project || now.sequence !== state.binding.sequence) throw Error('Active project or sequence changed.'); }
  }
  async function toggleDone(item) {
    if (busy) return;
    try { const expected = state.binding || state.cacheBinding; if (expected && window.MNHost.context) { const now = await window.MNHost.context(); if (now.project !== expected.project || now.sequence !== expected.sequence) throw Error('Active project or sequence changed.'); } state.done[item.id] = !state.done[item.id]; persist(); render(); }
    catch (e) { status('Could not mark note: ' + e.message); }
  }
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
  function jumpTo(item) {
    const request = ++jumpRequest, boundReview = review, binding = state && state.binding, startedStatus = statusVersion;
    jumpQueue = jumpQueue.catch(() => {}).then(async () => {
      if (request !== jumpRequest || review !== boundReview) return;
      await requireBinding();
      if (request !== jumpRequest || review !== boundReview) return;
      await window.MNHost.jump(item, binding);
      if (request === jumpRequest && startedStatus === statusVersion) status('Jumped to the linked marker in the active sequence.');
    }).catch(e => { if (request === jumpRequest && startedStatus === statusVersion) status('Could not jump: ' + e.message); });
    return jumpQueue;
  }
  function clearReview() {
    review = null; state = null; selected = null; bytesForCache = null; $('reviewWorkspace').hidden = true; $('emptyState').hidden = false; $('import').disabled = true; $('deleteDone').disabled = true;
  }
  async function syncContext() {
    if (syncing || busy || !window.MNHost.loadCache) return;
    syncing = true;
    const generation = loadingGeneration;
    try {
      const binding = window.MNHost.context ? await window.MNHost.context() : null;
      if (binding && activeBinding && binding.project === activeBinding.project && binding.sequence === activeBinding.sequence) return;
      if (!binding && activeBinding) return;
      await cacheQueue;
      const saved = await window.MNHost.loadCache(binding);
      if (generation !== loadingGeneration || busy) return;
      if (saved && saved.bytes && saved.state && saved.state.key !== fingerprint(saved.bytes)) { clearReview(); activeBinding = binding; throw Error('Cached ZIP and progress do not match'); }
      activeBinding = binding;
      if (saved && saved.bytes && (!binding || (saved.state && (saved.state.binding || saved.state.cacheBinding) && (saved.state.binding || saved.state.cacheBinding).project === binding.project && (saved.state.binding || saved.state.cacheBinding).sequence === binding.sequence))) {
        await load(saved.bytes, saved.state); status('Review and progress restored for the active project and sequence.');
      } else if (review && state && !state.binding && (!state.cacheBinding || !binding || (state.cacheBinding.project === binding.project && state.cacheBinding.sequence === binding.sequence))) {
        // A newly opened package may be waiting for its first import.
        state.cacheBinding = binding; persist();
      } else {
        clearReview(); status('No review saved for this sequence. Open a review ZIP.');
      }
    } catch (e) { if (generation === loadingGeneration && !busy) status('Could not restore review progress: ' + e.message + '. Check the active project or open the original ZIP.'); }
    finally { syncing = false; }
  }
  window.MNLoadReview = load;
  if (window.MNHost.loadCache) { syncContext(); if (window.MNHost.context) window.setInterval(syncContext, 3000); }
})();
