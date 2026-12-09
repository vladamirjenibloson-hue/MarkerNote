(function () {
  'use strict';
  window.MNZip = window.fflate;
  const bridge = (name, args) => new Promise((resolve, reject) => {
    if (!window.__adobe_cep__) return reject(Error('Open this panel inside Premiere.'));
    const call = name + '(' + args.map(v => JSON.stringify(v).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')).join(',') + ')';
    window.__adobe_cep__.evalScript(call, result => {
      if (!result || result === 'EvalScript error.' || result.indexOf('ERROR|') === 0) reject(Error(result ? result.replace(/^ERROR\|/, '') : 'Premiere bridge failed.'));
      else resolve(result);
    });
  });
  function positionsFor(manifest, info, expected) {
    const sequenceId = info[1], zero = Number(info[2]) / 254016000000, fps = 254016000000 / Number(info[3]), projectId = info[4];
    if (!projectId || (expected && (expected.project !== projectId || expected.sequence !== sequenceId))) throw Error('Active project or sequence changed.');
    if (!Number.isFinite(zero) || !Number.isFinite(fps) || Math.abs(fps - manifest.fps) > .001) throw Error('Sequence frame rate does not match the package.');
    const positions = manifest.markers.map(m => ({m, seconds:m.startFrame / manifest.fps - zero, duration:(m.endFrame - m.startFrame) / manifest.fps}));
    if (positions.some(p => p.seconds < -0.000001)) throw Error('A marker is before the sequence start. Check the sequence timecode and clip offset.');
    return { sequenceId, projectId, positions };
  }
  function cache(mode, value, binding) {
    const key = binding ? JSON.stringify([binding.project, binding.sequence]) : "last";
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('MarkerNoteReviewCache', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('state');
      request.onerror = () => reject(request.error || Error('Cache unavailable'));
      request.onsuccess = () => {
        const db = request.result, tx = db.transaction('state', mode === 'load' ? 'readonly' : 'readwrite');
        const store = tx.objectStore('state');
        const operation = mode === 'save' ? store.put(value, key) : mode === 'clear' ? store.clear() : store.get(key);
        tx.oncomplete = () => { db.close(); resolve(operation.result); }; tx.onerror = () => { db.close(); reject(tx.error || Error('Cache unavailable')); };
      };
    });
  }
  window.MNHost = {
    saveCache: value => cache('save', value, value.state && (value.state.binding || value.state.cacheBinding)),
    clearCache: () => cache('clear', null, null),
    loadCache: async binding => {
      const saved = await cache('load', null, binding); if (saved || !binding) return saved;
      const legacy = await cache('load', null, null);
      return legacy && legacy.state && legacy.state.binding && legacy.state.binding.project === binding.project && legacy.state.binding.sequence === binding.sequence ? legacy : null;
    },
    open: () => new Promise((resolve, reject) => {
      const input = document.getElementById('file'); input.value = '';
      let settled = false, reading = false;
      function finish(value, error) { if (settled) return; settled = true; window.removeEventListener('focus', onFocus); input.onchange = input.oncancel = null; error ? reject(error) : resolve(value); }
      function onFocus() { setTimeout(() => { if (!reading && !input.files.length) finish(null); }, 500); }
      input.oncancel = () => finish(null);
      input.onchange = () => { const file = input.files[0]; if (!file) return finish(null); reading = true; const r = new FileReader(); r.onload = () => finish({bytes:r.result, name:file.name}); r.onerror = () => finish(null, Error('Could not read the review ZIP.')); r.readAsArrayBuffer(file); };
      window.addEventListener('focus', onFocus); input.click();
    }),
    context: async () => { const parts = (await bridge('MN_context', [])).split('|'); return { project: parts[1], sequence: parts[2] }; },
    inspectMarkers: async (binding, ids) => {
      const result = (await bridge('MN_inspect', [binding.project, binding.sequence, ids])).split('|');
      const counts = ids.length ? result[1].split(',').map(Number) : [];
      if (result[0] !== 'OK' || counts.length !== ids.length || counts.some(n => !Number.isSafeInteger(n) || n < 0)) throw Error('Invalid marker inspection response.');
      return counts;
    },
    preflightImport: async (manifest, binding) => { positionsFor(manifest, (await bridge('MN_info', [])).split('|'), binding); },
    deleteMarker: async (binding, item) => { await bridge('MN_delete', [binding.project, binding.sequence, item.id]); },
    updateMarker: async (binding, item, name, comment) => { await bridge('MN_update', [binding.project, binding.sequence, item.id, name, comment]); },
    addAtPlayhead: async (binding, item, fps) => { const result = await bridge('MN_add_at_playhead', [binding.project, binding.sequence, item, fps]); return Number(result.split('|')[1]); },
    importMarkers: async (manifest, status, expected, onResult) => {
      const { sequenceId, projectId, positions } = positionsFor(manifest, (await bridge('MN_info', [])).split('|'), expected);
      let added = 0, skipped = 0, collisions = 0;
      for (const p of positions) {
        status('Importing ' + (added + skipped + collisions + 1) + ' / ' + positions.length + '…');
        const result = await bridge('MN_add', [sequenceId, p.m, Math.max(0, p.seconds), p.duration, projectId]);
        if (result === 'OK') added++; else if (result === 'SKIP') skipped++; else if (result === 'COLLISION') collisions++; else throw Error('Unexpected Premiere response: ' + result);
        if (onResult) onResult(p.m, result === 'COLLISION' ? 'collision' : 'linked');
      }
      return 'Imported ' + added + ', already linked ' + skipped + ', skipped existing time collisions ' + collisions + '.';
    },
    jump: async (marker, binding) => { await bridge('MN_jump', [marker.id, binding.project, binding.sequence]); }
  };
})();
