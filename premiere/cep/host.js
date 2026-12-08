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
  function cache(mode, value, binding) {
    const key = binding ? JSON.stringify([binding.project, binding.sequence]) : "last";
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('MarkerNoteReviewCache', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('state');
      request.onerror = () => reject(request.error || Error('Cache unavailable'));
      request.onsuccess = () => {
        const db = request.result, tx = db.transaction('state', mode === 'save' ? 'readwrite' : 'readonly');
        const operation = mode === 'save' ? tx.objectStore('state').put(value, key) : tx.objectStore('state').get(key);
        tx.oncomplete = () => { db.close(); resolve(operation.result); }; tx.onerror = () => { db.close(); reject(tx.error || Error('Cache unavailable')); };
      };
    });
  }
  window.MNHost = {
    saveCache: value => cache('save', value, value.state && (value.state.binding || value.state.cacheBinding)),
    loadCache: async binding => {
      const saved = await cache('load', null, binding); if (saved || !binding) return saved;
      const legacy = await cache('load', null, null);
      return legacy && legacy.state && legacy.state.binding && legacy.state.binding.project === binding.project && legacy.state.binding.sequence === binding.sequence ? legacy : null;
    },
    open: () => new Promise(resolve => {
      const input = document.getElementById('file'); input.value = '';
      input.onchange = () => { const file = input.files[0]; if (!file) return resolve(null); const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => resolve(null); r.readAsArrayBuffer(file); };
      input.click();
    }),
    context: async () => { const parts = (await bridge('MN_context', [])).split('|'); return { project: parts[1], sequence: parts[2] }; },
    deleteMarker: async (binding, item) => { await bridge('MN_delete', [binding.project, binding.sequence, item.id]); },
    updateMarker: async (binding, item, name, comment) => { await bridge('MN_update', [binding.project, binding.sequence, item.id, name, comment]); },
    addAtPlayhead: async (binding, item, fps) => { const result = await bridge('MN_add_at_playhead', [binding.project, binding.sequence, item, fps]); return Number(result.split('|')[1]); },
    importMarkers: async (manifest, status) => {
      const info = (await bridge('MN_info', [])).split('|');
      const sequenceId = info[1], zero = Number(info[2]) / 254016000000, fps = 254016000000 / Number(info[3]);
      if (!Number.isFinite(zero) || !Number.isFinite(fps) || Math.abs(fps - manifest.fps) > .001) throw Error('Sequence frame rate does not match the package.');
      const positions = manifest.markers.map(m => ({ m, seconds: m.startFrame / manifest.fps - zero, duration: (m.endFrame - m.startFrame) / manifest.fps }));
      if (positions.some(p => p.seconds < -0.000001)) throw Error('A marker is before the sequence start. Check the sequence timecode and clip offset.');
      let added = 0, skipped = 0, collisions = 0;
      for (const p of positions) {
        status('Importing ' + (added + skipped + collisions + 1) + ' / ' + positions.length + '…');
        const result = await bridge('MN_add', [sequenceId, p.m, Math.max(0, p.seconds), p.duration]);
        if (result === 'OK') added++; else if (result === 'SKIP') skipped++; else if (result === 'COLLISION') collisions++; else throw Error('Unexpected Premiere response: ' + result);
      }
      return 'Imported ' + added + ', already linked ' + skipped + ', skipped existing time collisions ' + collisions + '.';
    },
    jump: async (marker, binding) => { await bridge('MN_jump', [marker.id, binding.project, binding.sequence]); }
  };
})();
