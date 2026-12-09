(function () {
  'use strict';
  window.MNZip = require('./fflate.js');
  window.MarkerNoteReview = require('./review-core.js');
  const uxp = require('uxp'), ppro = require('premierepro');
  const tick = seconds => ppro.TickTime.createWithSeconds(seconds);
  const tag = id => window.MarkerNoteReview.tag(id);
  const find = (markers, id) => markers.find(m => String(m.getComments() || '').indexOf(tag(id)) >= 0);
  async function active() {
    const project = await ppro.Project.getActiveProject();
    if (!project) throw Error('Open a project and sequence first.');
    const sequence = await project.getActiveSequence();
    if (!sequence) throw Error('Open a sequence first.');
    return { project, sequence };
  }
  async function positionsFor(manifest, binding) {
    const { project, sequence } = await active();
    const projectId = String(project.guid), seqId = String(sequence.guid);
    if (binding && (binding.project !== projectId || binding.sequence !== seqId)) throw Error('Active project or sequence changed.');
    const zero = (await sequence.getZeroPoint()).seconds, fps = 254016000000 / Number(await sequence.getTimebase());
    if (!Number.isFinite(zero) || !Number.isFinite(fps) || Math.abs(fps - manifest.fps) > .001) throw Error('Sequence frame rate does not match the package.');
    const positions = manifest.markers.map(m => ({m, seconds:m.startFrame / manifest.fps - zero, duration:(m.endFrame - m.startFrame) / manifest.fps}));
    if (positions.some(p => p.seconds < -0.000001)) throw Error('A marker is before the sequence start. Check the sequence timecode and clip offset.');
    return { project, sequence, projectId, seqId, positions };
  }
  window.MNHost = {
    saveCache: async value => {
      const folder = await uxp.storage.localFileSystem.getDataFolder(), binding = value.state && (value.state.binding || value.state.cacheBinding);
      const projectKey = binding ? encodeURIComponent(binding.project) : '';
      const suffix = binding ? projectKey.length + '-' + projectKey + '-' + encodeURIComponent(binding.sequence) : 'last';
      if (suffix.length > 180) throw Error('Project identifiers are too long for local storage.');
      const zipFile = await folder.createFile('review-' + suffix + '.zip', { overwrite: true });
      await zipFile.write(value.bytes, { format: uxp.storage.formats.binary });
      const stateFile = await folder.createFile('review-' + suffix + '.json', { overwrite: true });
      await stateFile.write(JSON.stringify(value.state));
    },
    clearCache: async () => {
      const folder = await uxp.storage.localFileSystem.getDataFolder(), entries = await folder.getEntries();
      for (const entry of entries) if (entry.isFile && (/^review-.*\.(zip|json)$/.test(entry.name) || entry.name === 'review.zip' || entry.name === 'review-state.json')) await entry.delete();
    },
    loadCache: async binding => {
      const folder = await uxp.storage.localFileSystem.getDataFolder();
      const projectKey = binding ? encodeURIComponent(binding.project) : '';
      const suffix = binding ? projectKey.length + '-' + projectKey + '-' + encodeURIComponent(binding.sequence) : 'last';
      if (suffix.length > 180) throw Error('Project identifiers are too long for local storage.');
      async function read(zipName, stateName) {
        try { const zipFile = await folder.getEntry(zipName), stateFile = await folder.getEntry(stateName);
          return { bytes: await zipFile.read({ format: uxp.storage.formats.binary }), state: JSON.parse(await stateFile.read()) };
        } catch (e) { return null; }
      }
      const saved = await read('review-' + suffix + '.zip', 'review-' + suffix + '.json');
      if (saved || !binding) return saved;
      const legacy = await read('review.zip', 'review-state.json');
      return legacy && legacy.state && legacy.state.binding && legacy.state.binding.project === binding.project && legacy.state.binding.sequence === binding.sequence ? legacy : null;
    },
    open: async () => {
      const file = await uxp.storage.localFileSystem.getFileForOpening({ types: ['zip'] });
      return file ? { bytes: await file.read({ format: uxp.storage.formats.binary }), name: file.name } : null;
    },
    context: async () => { const { project, sequence } = await active(); if (!project.guid || !sequence.guid) throw Error('Cannot identify the active project and sequence safely.'); return { project: String(project.guid), sequence: String(sequence.guid) }; },
    inspectMarkers: async (binding, ids) => {
      const { project, sequence } = await active();
      if (String(project.guid) !== binding.project || String(sequence.guid) !== binding.sequence) throw Error('Active project or sequence changed.');
      const group = await ppro.Markers.getMarkers(sequence); if (!group) throw Error('Could not access sequence markers.');
      const markers = await group.getMarkers(), current = await active();
      if (String(current.project.guid) !== binding.project || String(current.sequence.guid) !== binding.sequence) throw Error('Active project or sequence changed.');
      return ids.map(id => markers.filter(m => String(m.getComments() || '').indexOf(tag(id)) >= 0).length);
    },
    preflightImport: async (manifest, binding) => { await positionsFor(manifest, binding); },
    deleteMarker: async (binding, item) => {
      const { project, sequence } = await active();
      if (String(project.guid) !== binding.project || String(sequence.guid) !== binding.sequence) throw Error('Active project or sequence changed.');
      const group = await ppro.Markers.getMarkers(sequence), matches = (await group.getMarkers()).filter(m => String(m.getComments() || '').indexOf(tag(item.id)) >= 0);
      if (matches.length !== 1) throw Error('Expected exactly one linked marker; found ' + matches.length + '. Nothing deleted.');
      const beforeDelete = await active();
      if (String(beforeDelete.project.guid) !== binding.project || String(beforeDelete.sequence.guid) !== binding.sequence) throw Error('Active project or sequence changed.');
      let committed = false;
      project.lockedAccess(() => { const action = group.createRemoveMarkerAction(matches[0]); committed = project.executeTransaction(c => c.addAction(action), 'Delete completed MarkerNote marker'); });
      if (!committed) throw Error('Premiere rejected the deletion.');
      if (find(await group.getMarkers(), item.id)) throw Error('Premiere did not remove the marker.');
    },
    updateMarker: async (binding, item, name, comment) => {
      const { project, sequence } = await active();
      if (String(project.guid) !== binding.project || String(sequence.guid) !== binding.sequence) throw Error('Active project or sequence changed.');
      const group = await ppro.Markers.getMarkers(sequence), matches = (await group.getMarkers()).filter(m => String(m.getComments() || '').indexOf(tag(item.id)) >= 0);
      if (matches.length !== 1) throw Error('Expected exactly one linked marker; found ' + matches.length + '.');
      let committed = false;
      project.lockedAccess(() => { const nameAction = matches[0].createSetNameAction(name), commentAction = matches[0].createSetCommentsAction(comment + (comment ? '\n' : '') + tag(item.id));
        committed = project.executeTransaction(c => { c.addAction(nameAction); c.addAction(commentAction); }, 'Edit MarkerNote marker'); });
      if (!committed) throw Error('Premiere rejected the edit.');
    },
    addAtPlayhead: async (binding, item, fpsExpected) => {
      const { project, sequence } = await active();
      if (String(project.guid) !== binding.project || String(sequence.guid) !== binding.sequence) throw Error('Active project or sequence changed.');
      const fps = 254016000000 / Number(await sequence.getTimebase()), zero = (await sequence.getZeroPoint()).seconds, position = (await sequence.getPlayerPosition()).seconds;
      if (!Number.isFinite(fps) || !Number.isFinite(zero) || !Number.isFinite(position) || position < 0 || Math.abs(fps - fpsExpected) > .001) throw Error('Invalid playhead or sequence frame rate mismatch.');
      const frame = Math.round((position + zero) * fpsExpected);
      if (frame < 0 || frame > 100000000) throw Error('Playhead is outside supported range.');
      const group = await ppro.Markers.getMarkers(sequence), existing = await group.getMarkers();
      if (find(existing, item.id)) throw Error('Marker ID already exists.');
      if (existing.some(m => Math.abs(m.getStart().seconds - position) < .000001)) throw Error('A marker already exists at the playhead.');
      const current = await active(); if (String(current.project.guid) !== binding.project || String(current.sequence.guid) !== binding.sequence) throw Error('Active project or sequence changed.');
      let committed = false;
      project.lockedAccess(() => { const action = group.createAddMarkerAction(item.name, 'Comment', tick(position), tick(0), item.comment + (item.comment ? '\n' : '') + tag(item.id));
        committed = project.executeTransaction(c => c.addAction(action), 'Add MarkerNote marker'); });
      if (!committed) throw Error('Premiere rejected the new marker.');
      const created = find(await group.getMarkers(), item.id); if (!created) throw Error('Marker created but could not be verified.');
      try { project.lockedAccess(() => { const action = created.createSetColorByIndexAction(item.color); project.executeTransaction(c => c.addAction(action), 'Set MarkerNote marker color'); }); } catch (_) { /* marker remains valid with default color */ }
      return frame;
    },
    importMarkers: async (manifest, status, expected, onResult) => {
      const { project, sequence, projectId, seqId, positions } = await positionsFor(manifest, expected);
      const group = await ppro.Markers.getMarkers(sequence);
      if (!group) throw Error('Could not access sequence markers.');
      let added = 0, skipped = 0, collisions = 0, colorFailures = 0;
      for (const p of positions) {
        status('Importing ' + (added + skipped + collisions + 1) + ' / ' + positions.length + '…');
        const current = await active();
        if (String(current.project.guid) !== projectId || String(current.sequence.guid) !== seqId) throw Error('Active project or sequence changed.');
        const existing = await group.getMarkers();
        if (find(existing, p.m.id)) { skipped++; if (onResult) onResult(p.m, 'linked'); continue; }
        if (existing.some(m => Math.abs(m.getStart().seconds - p.seconds) < .000001)) { collisions++; if (onResult) onResult(p.m, 'collision'); continue; }
        const beforeWrite = await active();
        if (String(beforeWrite.project.guid) !== projectId || String(beforeWrite.sequence.guid) !== seqId) throw Error('Active project or sequence changed.');
        let committed = false;
        project.lockedAccess(() => {
          const action = group.createAddMarkerAction(p.m.name, p.m.type === 'Web Link' ? 'WebLink' : p.m.type,
            tick(Math.max(0, p.seconds)), tick(p.duration), p.m.comment + (p.m.comment ? '\n' : '') + tag(p.m.id));
          committed = project.executeTransaction(compound => compound.addAction(action), 'Import MarkerNote marker');
        });
        if (!committed) throw Error('Premiere rejected a marker transaction.');
        added++;
        const created = find(await group.getMarkers(), p.m.id);
        if (!created) throw Error('Marker created but not found for verification.');
        if (onResult) onResult(p.m, 'linked');
        const beforeColor = await active();
        if (String(beforeColor.project.guid) !== projectId || String(beforeColor.sequence.guid) !== seqId) throw Error('Active project or sequence changed.');
        try {
          let colored = false;
          project.lockedAccess(() => {
            const action = created.createSetColorByIndexAction(p.m.color);
            colored = project.executeTransaction(compound => compound.addAction(action), 'Set MarkerNote marker color');
          });
          if (!colored) colorFailures++;
        } catch (_) { colorFailures++; }
      }
      return 'Imported ' + added + ', already linked ' + skipped + ', skipped existing time collisions ' + collisions + (colorFailures ? ', colors not applied ' + colorFailures : '') + '.';
    },
    jump: async (item, binding) => {
      const { project, sequence } = await active();
      if (binding && (String(project.guid) !== binding.project || String(sequence.guid) !== binding.sequence)) throw Error('Active project or sequence changed.');
      const group = await ppro.Markers.getMarkers(sequence);
      const marker = group && find(await group.getMarkers(), item.id);
      if (!marker) throw Error('Linked marker not found in the active sequence. Import it first, or restore its MarkerNote ID in the comments.');
      if (!await sequence.setPlayerPosition(marker.getStart())) throw Error('Premiere could not move the playhead.');
    }
  };
})();
