(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const colors = ['#61c070', '#e86868', '#b988e0', '#e89d5d', '#e4c95c', '#e2e2e2', '#6a9df0', '#6ecad2'];
  let review = null, selected = null, busy = false;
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
    const visible = review.manifest.markers.filter(m => !query || [m.name, m.comment, m.timecode].some(value => String(value || '').toLowerCase().includes(query)));
    $('markerCount').textContent = String(visible.length);
    $('noResults').hidden = visible.length > 0;
    visible.forEach(m => {
      const button = node('button', 'marker' + (m === selected ? ' selected' : '')); button.type = 'button';
      button.setAttribute('aria-pressed', m === selected ? 'true' : 'false');
      const dot = node('span', 'marker-dot'); dot.style.backgroundColor = colors[m.color] || colors[0]; dot.setAttribute('aria-hidden', 'true');
      const body = node('span', 'marker-body'), top = node('span', 'marker-top');
      top.appendChild(node('span', 'marker-time', m.timecode));
      if (m.endFrame > m.startFrame) top.appendChild(node('span', 'marker-kind', 'RANGE'));
      body.appendChild(top); body.appendChild(node('span', 'marker-name', m.name));
      if (m.comment) body.appendChild(node('span', 'marker-comment', m.comment));
      button.appendChild(dot); button.appendChild(body);
      if (m.image) { const icon = node('span', 'marker-image-icon', '▧'); icon.title = 'Annotated frame'; icon.setAttribute('aria-label', 'Annotated frame'); button.appendChild(icon); }
      button.onclick = () => { selected = m; render(); const active = list.querySelector('.marker.selected'); if (active) active.focus(); }; list.appendChild(button);
    });
    list.scrollTop = scrollTop;
    if (selected) {
      $('title').textContent = selected.name; $('note').textContent = selected.comment;
      $('note').hidden = !selected.comment;
      $('detailTime').textContent = selected.timecode;
      $('imageFrame').hidden = !selected.image; $('image').hidden = !selected.image; $('noImage').hidden = !!selected.image;
      $('image').src = selected.image ? 'data:image/png;base64,' + base64(review.files[selected.image]) : '';
    }
  }
  async function load(bytes) {
    const next = window.MarkerNoteReview.parse(bytes, window.MNZip);
    review = next; selected = null; $('search').value = ''; $('import').disabled = false;
    $('emptyState').hidden = true; $('reviewWorkspace').hidden = false;
    $('reviewName').textContent = next.manifest.video || next.manifest.project || 'Untitled review';
    $('summary').textContent = next.manifest.markers.length + ' markers · ' + next.manifest.fpsKey + ' fps';
    status('Review loaded. Check the active sequence and frame rate before importing.'); render();
  }
  async function openPackage() {
    if (busy) return;
    menu(false);
    try { const bytes = await window.MNHost.open(); if (bytes) await load(bytes); } catch (e) { status('Could not open package: ' + e.message); }
  }
  $('open').onclick = openPackage; $('openEmpty').onclick = openPackage;
  $('search').addEventListener('input', render);
  $('import').onclick = async () => {
    if (!review || busy) return; menu(false); busy = true; $('import').disabled = true;
    try {
      status('Checking the active sequence…');
      const result = await window.MNHost.importMarkers(review.manifest, msg => status(msg));
      status(result + ' Save the Premiere project.');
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
