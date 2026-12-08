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
  window.MNHost = {
    open: async () => {
      const file = await uxp.storage.localFileSystem.getFileForOpening({ types: ['zip'] });
      return file ? await file.read({ format: uxp.storage.formats.binary }) : null;
    },
    importMarkers: async (manifest, status) => {
      const { project, sequence } = await active();
      const seqId = String(sequence.guid), projectId = String(project.guid);
      const zero = (await sequence.getZeroPoint()).seconds;
      const fps = 254016000000 / Number(await sequence.getTimebase());
      if (!Number.isFinite(zero) || !Number.isFinite(fps) || Math.abs(fps - manifest.fps) > .001) throw Error('Sequence frame rate does not match the package.');
      const positions = manifest.markers.map(m => ({ m, seconds: m.startFrame / manifest.fps - zero, duration: (m.endFrame - m.startFrame) / manifest.fps }));
      if (positions.some(p => p.seconds < -0.000001)) throw Error('A marker is before the sequence start. Check the sequence timecode and clip offset.');
      const group = await ppro.Markers.getMarkers(sequence);
      if (!group) throw Error('Could not access sequence markers.');
      let added = 0, skipped = 0, collisions = 0, colorFailures = 0;
      for (const p of positions) {
        status('Importing ' + (added + skipped + collisions + 1) + ' / ' + positions.length + '…');
        const current = await active();
        if (String(current.project.guid) !== projectId || String(current.sequence.guid) !== seqId) throw Error('Active project or sequence changed.');
        const existing = await group.getMarkers();
        if (find(existing, p.m.id)) { skipped++; continue; }
        if (existing.some(m => Math.abs(m.getStart().seconds - p.seconds) < .000001)) { collisions++; continue; }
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
    jump: async item => {
      const { sequence } = await active(), group = await ppro.Markers.getMarkers(sequence);
      const marker = group && find(await group.getMarkers(), item.id);
      if (!marker) throw Error('Linked marker not found in the active sequence. Import it first, or restore its MarkerNote ID in the comments.');
      if (!await sequence.setPlayerPosition(marker.getStart())) throw Error('Premiere could not move the playhead.');
    }
  };
})();
