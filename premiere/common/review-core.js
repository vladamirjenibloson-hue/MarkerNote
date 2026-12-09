// Shared, host-independent review package validation. Never extracts paths to disk.
(function (root) {
  'use strict';
  const sha256 = typeof module !== 'undefined' && module.exports ? require('./sha256.js') : root.sha256;
  function digest(data) { if (!sha256) throw Error('SHA-256 support is unavailable.'); return sha256(data); }
  function parse(bytes, zip) {
    bytes = new Uint8Array(bytes);
    if (bytes.length > 100 * 1024 * 1024) throw Error('ZIP is larger than 100 MB.');
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (v.getUint32(i, true) === 0x06054b50 && i + 22 + v.getUint16(i + 20, true) === bytes.length) { eocd = i; break; }
    }
    if (eocd < 0 || v.getUint16(eocd + 4, true) || v.getUint16(eocd + 6, true)) throw Error('Invalid or multi-disk ZIP.');
    const count = v.getUint16(eocd + 10, true), dirSize = v.getUint32(eocd + 12, true), dirOffset = v.getUint32(eocd + 16, true);
    if (count > 2002 || dirOffset + dirSize > eocd) throw Error('ZIP directory exceeds limits.');
    let p = dirOffset, total = 0; const names = new Set();
    for (let i = 0; i < count; i++) {
      if (p + 46 > eocd || v.getUint32(p, true) !== 0x02014b50) throw Error('Invalid ZIP entry.');
      const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), size = v.getUint32(p + 24, true);
      const nameLen = v.getUint16(p + 28, true), extraLen = v.getUint16(p + 30, true), commentLen = v.getUint16(p + 32, true);
      if (p + 46 + nameLen + extraLen + commentLen > eocd || flags & 1 || ![0, 8].includes(method)) throw Error('Unsupported ZIP entry.');
      const name = zip.strFromU8(bytes.subarray(p + 46, p + 46 + nameLen));
      if (!/^(manifest\.json|markers\.tsv|images\/marker-[1-9][0-9]*\.png)$/.test(name) || names.has(name)) throw Error('Unsafe or duplicate ZIP path.');
      names.add(name); total += size;
      if (size > 20 * 1024 * 1024 || total > 100 * 1024 * 1024) throw Error('ZIP contents exceed limits.');
      p += 46 + nameLen + extraLen + commentLen;
    }
    if (p !== dirOffset + dirSize || !names.has('manifest.json')) throw Error('ZIP has no valid manifest.');
    const files = zip.unzipSync(bytes);
    const manifest = JSON.parse(zip.strFromU8(files['manifest.json']));
    if (manifest.format !== 'MarkerNote review package' || manifest.version !== 1 || !Number.isFinite(manifest.fps) || manifest.fps <= 0 || manifest.fps > 120 || !Array.isArray(manifest.markers) || manifest.markers.length > 2000) throw Error('Unsupported review manifest.');
    const ids = new Set();
    manifest.markers.forEach(m => {
      if (typeof m.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(m.id) || ids.has(m.id) || !Number.isSafeInteger(m.startFrame) || !Number.isSafeInteger(m.endFrame) || m.startFrame < 0 || m.endFrame < m.startFrame || m.endFrame > 100000000 || typeof m.name !== 'string' || m.name.length > 1000 || typeof m.comment !== 'string' || m.comment.length > 10000 || !Number.isInteger(m.color) || m.color < 0 || m.color > 7 || !['Comment', 'Chapter', 'Segmentation', 'Web Link'].includes(m.type)) throw Error('Invalid marker in manifest.');
      ids.add(m.id);
      if (m.image !== null && (typeof m.image !== 'string' || !/^images\/marker-[1-9][0-9]*\.png$/.test(m.image) || !files[m.image] || m.startFrame !== m.endFrame)) throw Error('Invalid marker image.');
      if (m.image) { const b = files[m.image]; if (b.length < 8 || b[0] !== 137 || b[1] !== 80 || b[2] !== 78 || b[3] !== 71 || b[4] !== 13 || b[5] !== 10 || b[6] !== 26 || b[7] !== 10) throw Error('Invalid PNG.'); }
    });
    return { manifest, files };
  }
  const core = { parse, digest, tag: id => '[MarkerNote:' + id + ']' };
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  else root.MarkerNoteReview = core;
})(typeof globalThis !== 'undefined' ? globalThis : this);
