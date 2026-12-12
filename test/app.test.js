'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const { IDBFactory } = require('fake-indexeddb');
const html = fs.readFileSync('index.html', 'utf8');
const appScript = html.match(/<script>\s*\(\(\) => \{[\s\S]*?<\/script>/)[0].replace(/^<script>/, '').replace(/<\/script>$/, '');
const i18n = fs.readFileSync('i18n.js', 'utf8');
const zipScript = fs.readFileSync('vendor/fflate.js', 'utf8');
const settle = () => new Promise(resolve => setTimeout(resolve, 30));
function setup(desktop, storage = {}) {
  const dom = new JSDOM(html, { url: 'http://localhost:8081', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  for (const [key, value] of Object.entries(storage)) w.localStorage.setItem(key, value);
  w.requestAnimationFrame = () => 1;
  w.indexedDB = new IDBFactory();
  w.fetch = async () => { throw new Error('offline'); };
  w.URL.createObjectURL = () => 'blob:video'; w.URL.revokeObjectURL = () => {};
  w.HTMLMediaElement.prototype.pause = function() {};
  w.HTMLMediaElement.prototype.play = function() { return Promise.resolve(); };
  w.confirm = () => true;
  if (desktop) w.markerNoteDesktop = desktop;
  w.eval(zipScript); w.eval(i18n); w.eval(appScript);
  return w;
}
function change(w, id, value) { const el = w.document.getElementById(id); el.value = value; el.dispatchEvent(new w.Event('change', { bubbles: true })); }
test('theme and languages persist, Arabic is RTL and marker type values remain stable', async () => {
  const w = setup(); await settle();
  change(w, 'themeSelect', 'light'); change(w, 'languageSelect', 'ar');
  assert.equal(w.document.documentElement.dataset.theme, 'light');
  assert.equal(w.document.documentElement.dir, 'rtl');
  assert.equal(w.document.getElementById('openBtn').textContent, 'فتح فيديو');
  assert.equal(w.document.querySelector('#mType option[value="Comment"]').value, 'Comment');
  assert.equal(JSON.parse(w.localStorage.getItem('markernote:appearance')).language, 'ar');
  change(w, 'languageSelect', 'so');
  assert.equal(w.document.documentElement.dir, 'ltr');
  assert.equal(w.document.getElementById('openBtn').textContent, 'Fur muuqaal');
  change(w, 'languageSelect', 'en');
  assert.equal(w.document.getElementById('openBtn').textContent, 'Open video');
  w.close();
});
test('desktop saves a path, reopens a project and relinks a missing video', async () => {
  const projects = new Map(); let selected = { name: 'clip.mp4', size: 123, lastModified: 1234, path: '/videos/clip.mp4', src: 'markernote://video/one' };
  let missing = false;
  const desktop = {
    listProjects: async () => [...projects.values()],
    saveProject: async p => { projects.set(p.id, structuredClone(p)); return structuredClone(p); },
    deleteProject: async p => projects.delete(p.id),
    pickVideo: async () => selected,
    openVideo: async p => missing ? null : { ...selected, path: p }
  };
  const w = setup(desktop); await settle();
  w.document.getElementById('openBtn').click(); await settle();
  assert.equal(projects.size, 1);
  const project = [...projects.values()][0];
  assert.equal(project.videoPath, '/videos/clip.mp4');
  w.document.getElementById('projectsBtn').click();
  w.document.querySelector('.project-actions button').click(); await settle();
  assert.equal(w.document.getElementById('video').src, 'markernote://video/one');
  missing = true; selected = { ...selected, path: '/new/clip.mp4', src: 'markernote://video/two' };
  w.document.getElementById('projectsBtn').click();
  w.document.querySelector('.project-actions button').click(); await settle();
  assert.equal([...projects.values()][0].videoPath, '/new/clip.mp4');
  assert.equal(projects.size, 1);
  w.close();
});
test('browser remembers a file handle, reopens and prompts to relink when missing', async () => {
  const w = setup(); await settle();
  const file = new w.File(['video'], 'clip.mp4', { type: 'video/mp4', lastModified: 44 });
  const handles = new Map(); let pickerCount = 0, missing = false, prompts = 0;
  w.indexedDB = { open() {
    const req = {};
    const db = { close() {}, transaction() {
      const tx = {};
      tx.objectStore = () => ({
        get(key) { const r = {}; setTimeout(() => { r.result = handles.get(key); r.onsuccess?.(); tx.oncomplete?.(); }, 0); return r; },
        put(value, key) { handles.set(key, value); const r = {}; setTimeout(() => { r.onsuccess?.(); tx.oncomplete?.(); }, 0); return r; },
        delete(key) { handles.delete(key); const r = {}; setTimeout(() => { r.onsuccess?.(); tx.oncomplete?.(); }, 0); return r; }
      });
      return tx;
    } };
    setTimeout(() => { req.result = db; req.onsuccess?.(); }, 0); return req;
  } };
  const handle = { queryPermission: async () => 'granted', getFile: async () => { if (missing) throw Error('missing'); return file; } };
  w.showOpenFilePicker = async () => { pickerCount++; return [handle]; };
  w.confirm = () => { prompts++; return false; };
  w.document.getElementById('openBtn').click(); await settle();
  assert.equal(pickerCount, 1);
  assert.equal(handles.size, 1);
  w.document.getElementById('projectsBtn').click();
  w.document.querySelector('.project-actions button').click(); await settle();
  assert.equal(pickerCount, 1);
  assert.equal(w.document.querySelector('#fileName').textContent.includes('clip.mp4'), true);
  missing = true;
  w.document.getElementById('projectsBtn').click();
  w.document.querySelector('.project-actions button').click(); await settle();
  assert.equal(prompts, 1);
  assert.equal(Object.keys(JSON.parse(w.localStorage.getItem('markernote:v2:projects'))).length, 1);
  w.close();
});

test('arrow shortcuts repeat seeking and adjust volume without intercepting controls or dialogs', async () => {
  const w = setup(); await settle();
  const video = w.document.getElementById('video');
  video.src = 'blob:video';
  Object.defineProperty(video, 'duration', { value: 60 });
  Object.defineProperty(video, 'paused', { value: false, configurable: true });
  video.currentTime = 20;
  const key = (name, options = {}, target = w.document.body) => {
    const event = new w.KeyboardEvent('keydown', { key: name, code: name, bubbles: true, cancelable: true, ...options });
    target.dispatchEvent(event);
    return event;
  };
  assert.equal(key('ArrowRight').defaultPrevented, true);
  key('ArrowRight', { repeat: true });
  assert.equal(video.currentTime, 26);
  key('ArrowLeft'); key('ArrowLeft', { repeat: true });
  assert.equal(video.currentTime, 20);
  key('ArrowLeft', { repeat: true, shiftKey: true });
  assert.equal(video.currentTime, 19);
  video.currentTime = 59; key('ArrowRight', { repeat: true });
  assert.equal(video.currentTime, 60);
  video.currentTime = 1; key('ArrowLeft', { repeat: true });
  assert.equal(video.currentTime, 0);
  key('ArrowDown'); key('ArrowDown', { repeat: true });
  assert.equal(video.volume, 0.9);
  key('ArrowUp', { repeat: true, shiftKey: true });
  assert.equal(video.volume, 0.91);
  assert.equal(video.playbackRate, 1);
  assert.equal(w.document.getElementById('playbackOverlayText').textContent, 'Volume 91%');
  key(']'); assert.equal(video.playbackRate, 1.25);
  key(']', { repeat: true }); assert.equal(video.playbackRate, 1.25);
  const seek = w.document.getElementById('seek');
  assert.equal(key('ArrowRight', { repeat: true }, seek).defaultPrevented, true);
  assert.equal(video.currentTime, 3);
  video.currentTime = 0;
  const select = w.document.getElementById('rate');
  assert.equal(key('ArrowUp', {}, select).defaultPrevented, false);
  const text = w.document.getElementById('currentTimeInput');
  assert.equal(key('ArrowRight', {}, text).defaultPrevented, false);
  key('ArrowDown', { ctrlKey: true });
  assert.equal(video.volume, 0.91);
  w.document.getElementById('projectsBtn').click();
  key('ArrowDown'); key('ArrowRight', { repeat: true });
  assert.equal(video.volume, 0.91);
  assert.equal(video.currentTime, 0);
  w.document.getElementById('projectsClose').click();
  await new Promise(resolve => setTimeout(resolve, 400));
  assert.equal(JSON.parse(w.localStorage.getItem('markernote:v2:settings')).volume, 0.91);
  w.close();
});

test('playback overlay reflects controls, localization, and disappears after the latest action', async () => {
  const w = setup(); await settle();
  const video = w.document.getElementById('video');
  video.src = 'blob:video';
  Object.defineProperty(video, 'duration', { value: 60 });
  const overlay = w.document.getElementById('playbackOverlay');
  const text = w.document.getElementById('playbackOverlayText');
  const icon = w.document.getElementById('playbackOverlayIcon');
  assert.equal(overlay.parentElement.id, 'videoWrap');
  assert.equal(overlay.getAttribute('role'), 'status');
  assert.equal(overlay.getAttribute('aria-hidden'), 'true');
  video.dispatchEvent(new w.Event('play'));
  assert.equal(text.textContent, 'Playing'); assert.equal(icon.textContent, '▶');
  assert.equal(overlay.getAttribute('aria-hidden'), 'false');
  video.dispatchEvent(new w.Event('pause'));
  assert.equal(text.textContent, 'Paused');
  Object.defineProperty(video, 'ended', { value: true, configurable: true });
  video.dispatchEvent(new w.Event('pause'));
  assert.equal(text.textContent, 'Video ended');
  w.document.getElementById('fasterBtn').click();
  assert.equal(text.textContent, 'Playback speed 1.25×');
  const rate = w.document.getElementById('rate'); rate.value = '2';
  rate.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(text.textContent, 'Playback speed 2×');
  const slider = w.document.getElementById('volumeSlider'); slider.value = '0.3';
  slider.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(text.textContent, 'Volume 30%');
  w.document.getElementById('muteBtn').click();
  assert.equal(text.textContent, 'Volume muted');
  w.document.getElementById('muteBtn').click();
  assert.equal(text.textContent, 'Volume 30%');
  w.document.getElementById('videoWrap').dispatchEvent(new w.WheelEvent('wheel', { deltaY: -1, bubbles: true, cancelable: true }));
  assert.equal(text.textContent, 'Volume 35%');
  w.document.getElementById('fwdBtn').click();
  assert.equal(text.textContent, 'Seek 00:00:03:00');
  change(w, 'languageSelect', 'ar');
  video.dispatchEvent(new w.Event('play'));
  assert.equal(text.textContent, 'جارٍ التشغيل');
  change(w, 'languageSelect', 'so');
  video.dispatchEvent(new w.Event('pause'));
  assert.equal(text.textContent, 'Muuqaalku wuu dhammaaday');
  await new Promise(resolve => setTimeout(resolve, 700));
  w.document.getElementById('slowerBtn').click();
  await new Promise(resolve => setTimeout(resolve, 700));
  assert.equal(overlay.classList.contains('show'), true);
  await new Promise(resolve => setTimeout(resolve, 700));
  assert.equal(overlay.classList.contains('show'), false);
  assert.equal(overlay.getAttribute('aria-hidden'), 'true');
  w.close();
});

test('left and right step frames while paused and seek while playing', async () => {
  const w = setup(); await settle();
  const video = w.document.getElementById('video');
  video.src = 'blob:video';
  Object.defineProperty(video, 'duration', { value: 60 });
  let paused = true;
  Object.defineProperty(video, 'paused', { get: () => paused, configurable: true });
  video.pause = () => { paused = true; };
  const key = (name, options = {}, target = w.document.body) => {
    const event = new w.KeyboardEvent('keydown', { key: name, code: name, bubbles: true, cancelable: true, ...options });
    target.dispatchEvent(event);
    return event;
  };
  const near = (expected) => assert.ok(Math.abs(video.currentTime - expected) < 1e-8, `${video.currentTime} != ${expected}`);
  video.currentTime = 10;
  assert.equal(key('ArrowRight').defaultPrevented, true); near(10.04);
  assert.equal(w.document.getElementById('playbackOverlayText').textContent, 'Frame 00:00:10:01');
  key('ArrowRight', { repeat: true }); near(10.08);
  key('ArrowLeft'); key('ArrowLeft', { repeat: true }); near(10);
  key('ArrowLeft', { shiftKey: true }); near(9.96);
  const fps = w.document.getElementById('fps'); fps.value = '29.97';
  fps.dispatchEvent(new w.Event('change', { bubbles: true }));
  video.currentTime = 10;
  key('ArrowRight'); near(10 + 1001 / 30000);
  video.currentTime = 0.01; key('ArrowLeft'); near(0);
  video.currentTime = 59.99; key('ArrowRight'); near(60);
  video.currentTime = 10; key('l'); near(13); // J/L remain seek controls when paused.
  paused = false;
  video.currentTime = 10; key('ArrowRight'); near(13);
  key('ArrowRight', { repeat: true }); near(16);
  key('ArrowLeft', { shiftKey: true }); near(15);
  assert.equal(paused, false);
  paused = true;
  key('ArrowLeft'); near(15 - 1001 / 30000);
  const text = w.document.getElementById('currentTimeInput');
  assert.equal(key('ArrowRight', {}, text).defaultPrevented, false);
  const before = video.currentTime;
  w.document.getElementById('projectsBtn').click();
  key('ArrowRight'); near(before);
  w.close();
});

test('range shortcuts, editable boundaries, mixed Markerbox exports and project persistence', async () => {
  const projects = new Map(); let savedTSV = '';
  const selected = { name: 'clip.mp4', size: 123, lastModified: 1234, path: '/videos/clip.mp4', src: 'markernote://video/one' };
  const desktop = {
    listProjects: async () => [...projects.values()],
    saveProject: async (p, tsv) => { projects.set(p.id, structuredClone(p)); savedTSV = tsv; return structuredClone(p); },
    deleteProject: async p => projects.delete(p.id),
    pickVideo: async () => selected,
    openVideo: async () => selected
  };
  const w = setup(desktop); await settle();
  const d = w.document, click = id => d.getElementById(id).click();
  let copied = ''; Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async s => { copied = s; } } });
  click('openBtn'); await settle();
  const video = d.getElementById('video');
  Object.defineProperty(video, 'readyState', { value: 4 });
  Object.defineProperty(video, 'duration', { value: 100 });
  const key = (k, target = d.body, options = {}) => { const e = new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...options }); target.dispatchEvent(e); return e; };
  change(w, 'startTC', '01:00:00:00');
  key('n'); assert.match(d.getElementById('toast').textContent, /start first/);
  video.currentTime = 10; key('b');
  assert.match(d.getElementById('rangeStatus').textContent, /01:00:10:00/);
  video.currentTime = 9; key('n');
  assert.match(d.getElementById('toast').textContent, /after the start/);
  video.currentTime = 10.01; key('n');
  assert.match(d.getElementById('toast').textContent, /after the start/);
  video.currentTime = 15; key('n');
  assert.equal(d.getElementById('mStart').value, '01:00:10:00');
  assert.equal(d.getElementById('mEnd').value, '01:00:15:00');
  click('cancelMarker'); assert.match(d.getElementById('rangeStatus').textContent, /01:00:10:00/);
  key('n'); d.getElementById('mTitle').value = 'Range'; click('saveMarker');
  assert.equal(d.getElementById('rangeStatus').textContent, 'No range start set');
  assert.match(d.querySelector('.m-tc').textContent, /01:00:10:00 → 01:00:15:00/);
  assert.ok(d.querySelector('.tick.range')); assert.equal(d.querySelector('.tick.range').style.width, '5%');
  video.currentTime = 20; key('m'); d.getElementById('mTitle').value = 'Point'; click('saveMarker');
  click('copyBtn'); await settle();
  assert.equal(copied, '01:00:10:00\t01:00:15:00\t4\tComment\tRange\t\r\n01:00:20:00\t01:00:20:00\t4\tComment\tPoint\t\r\n');
  click('saveBtn'); await settle();
  assert.equal(savedTSV, copied);
  assert.equal([...projects.values()][0].markers[0].endTime, 15);
  // An invalid boundary does not close the editor or damage the marker.
  d.querySelector('.marker button').click(); d.getElementById('mEnd').value = '01:00:09:00'; click('saveMarker');
  assert.equal(d.getElementById('modalBackdrop').classList.contains('hidden'), false);
  d.getElementById('mEnd').value = '01:00:16:00'; click('saveMarker');
  click('saveBtn'); await settle();
  assert.equal([...projects.values()][0].markers[0].endTime, 16);
  click('projectsBtn'); d.querySelector('.project-actions button').click(); await settle();
  assert.match(d.querySelector('.m-tc').textContent, /01:00:16:00/);
  // Inputs and other dialogs must not trigger B/N.
  key('b', d.getElementById('currentTimeInput'));
  assert.equal(d.getElementById('rangeStatus').textContent, 'No range start set');
  click('projectsBtn'); key('b'); click('projectsClose');
  assert.equal(d.getElementById('rangeStatus').textContent, 'No range start set');
  click('rangeStartBtn'); assert.match(d.getElementById('rangeStatus').textContent, /Range start/);
  click('rangeClearBtn'); assert.equal(d.getElementById('rangeStatus').textContent, 'No range start set');
  change(w, 'languageSelect', 'ar'); assert.equal(d.getElementById('rangeStartBtn').textContent, 'تحديد البداية (B)');
  change(w, 'languageSelect', 'so'); assert.equal(d.getElementById('rangeStartBtn').textContent, 'Deji bilowga (B)');
  w.close();
});

test('Premiere CSV and converter preserve range end times and legacy points', async () => {
  const w = setup(); await settle(); const d = w.document;
  let blob; w.URL.createObjectURL = b => { blob = b; return 'blob:download'; };
  w.HTMLAnchorElement.prototype.click = function() {};
  const video = d.getElementById('video'); video.src = 'blob:video';
  Object.defineProperty(video, 'readyState', { value: 4 }); Object.defineProperty(video, 'duration', { value: 100 });
  const click = id => d.getElementById(id).click();
  video.currentTime = 10; click('rangeStartBtn'); video.currentTime = 15; click('rangeEndBtn');
  d.getElementById('mTitle').value = 'Range'; click('saveMarker');
  video.currentTime = 20; click('addBtn'); d.getElementById('mTitle').value = 'Point'; click('saveMarker');
  change(w, 'exportFormat', 'premiere'); click('exportBtn');
  const csv = await new Promise((resolve, reject) => { const r = new w.FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsText(blob, 'utf-16le'); });
  assert.match(csv, /Range\t\t00:00:10:00\t00:00:15:00\t00:00:05:00\tComment/);
  assert.match(csv, /Point\t\t00:00:20:00\t00:00:20:00\t00:00:00:00\tComment/);
  click('converterBtn'); d.getElementById('csvInput').value = csv; click('convertBtn');
  const rows = d.getElementById('csvOutput').value.trim().split('\n');
  assert.match(rows[0], /^00:00:10:00\t00:00:15:00/); assert.match(rows[1], /^00:00:20:00\t00:00:20:00/);
  d.getElementById('csvInput').value = '00:00:20:00\t00:00:00:00\t4\tComment\tOld point\t'; click('convertBtn');
  assert.match(d.getElementById('csvOutput').value, /^00:00:20:00\t00:00:20:00/);
  w.close();
});

test('JSON round-trip retains ranges, legacy markers and rejects invalid drop-frame boundaries', async () => {
  const w = setup(); await settle(); const d = w.document;
  const video = d.getElementById('video'); video.src = 'blob:video';
  Object.defineProperty(video, 'readyState', { value: 4 }); Object.defineProperty(video, 'duration', { value: 200 });
  const click = id => d.getElementById(id).click();
  let blob; w.URL.createObjectURL = b => { blob = b; return 'blob:download'; }; w.HTMLAnchorElement.prototype.click = function() {};
  change(w, 'fps', '29.97df');
  video.currentTime = 60; click('rangeStartBtn'); video.currentTime = 70; click('rangeEndBtn');
  d.getElementById('mEnd').value = '00:01:00;00'; click('saveMarker');
  assert.equal(d.getElementById('modalBackdrop').classList.contains('hidden'), false);
  d.getElementById('mEnd').value = '00:01:10;00'; click('saveMarker');
  change(w, 'exportFormat', 'json'); click('exportBtn');
  const json = await new Promise((resolve, reject) => { const r = new w.FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsText(blob); });
  const data = JSON.parse(json); assert.equal(data.markers.length, 1); assert.ok(data.markers[0].endTime > data.markers[0].time);
  data.markers.push({ id: 'legacy', time: 4, title: 'Legacy', note: '', color: 4, type: 'Comment' });
  const file = new w.File([JSON.stringify(data)], 'backup.json', { type: 'application/json' });
  const input = d.getElementById('importFile'); Object.defineProperty(input, 'files', { value: [file] });
  input.dispatchEvent(new w.Event('change', { bubbles: true })); await settle();
  assert.equal(d.querySelectorAll('.marker').length, 2); assert.equal(d.querySelectorAll('.tick.range').length, 1);
  change(w, 'exportFormat', 'json'); click('exportBtn');
  const restored = JSON.parse(await new Promise((resolve, reject) => { const r = new w.FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsText(blob); }));
  assert.equal(restored.markers.find(m => m.id === 'legacy').endTime, null);
  assert.ok(restored.markers.find(m => m.id !== 'legacy').endTime > 60);
  w.close();
});

test('A captures a point annotation while M and B/N remain text-only, and ZIP contains only annotated images', async () => {
  const w = setup(); await settle(); const d = w.document;
  const canvasProto = w.HTMLCanvasElement.prototype;
  canvasProto.getContext = () => ({ clearRect() {}, drawImage() {}, beginPath() {}, moveTo() {}, lineTo() {}, rect() {}, stroke() {}, closePath() {}, fill() {}, save() {}, restore() {}, ellipse() {}, arc() {}, fillText() {} });
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  canvasProto.toDataURL = () => png;
  const video = d.getElementById('video'); video.src = 'blob:video';
  Object.defineProperties(video, { readyState: {value: 4}, duration: {value: 100}, videoWidth: {value: 1920}, videoHeight: {value: 1080} });
  const click = id => d.getElementById(id).click();
  const key = k => d.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  video.currentTime = 10; key('a');
  assert.equal(d.getElementById('annotationSection').classList.contains('hidden'), false);
  assert.equal(d.getElementById('markerModal').classList.contains('annotation-mode'), true);
  assert.equal(d.getElementById('mEnd').disabled, true);
  d.getElementById('mTitle').value = 'Visual'; d.getElementById('mNote').value = 'Visual note'; click('saveMarker');
  video.currentTime = 20; key('m');
  assert.equal(d.getElementById('annotationSection').classList.contains('hidden'), true);
  assert.equal(d.getElementById('markerModal').classList.contains('annotation-mode'), false);
  d.getElementById('mNote').value = 'First note line\nSecond note line'; click('saveMarker');
  video.currentTime = 25; key('b'); video.currentTime = 30; key('n');
  assert.equal(d.getElementById('annotationSection').classList.contains('hidden'), true);
  d.getElementById('mTitle').value = 'Range'; d.getElementById('mNote').value = 'Range note'; click('saveMarker');
  assert.match(d.querySelector('.m-name').textContent, /✎ Visual/);
  let blob; w.URL.createObjectURL = b => { blob = b; return 'blob:download'; }; w.HTMLAnchorElement.prototype.click = function() {};
  assert.equal(d.getElementById('exportFormat').value, 'package');
  click('exportBtn');
  const buffer = await new Promise((resolve, reject) => { const r = new w.FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsArrayBuffer(blob); });
  const core = require('../premiere/common/review-core.js');
  const zip = require('../vendor/fflate.js');
  const review = core.parse(new Uint8Array(buffer), zip);
  assert.equal(review.manifest.markers.length, 3);
  assert.equal(review.manifest.markers[0].image, 'images/marker-1.png');
  assert.equal(review.manifest.markers[1].image, null);
  assert.equal(review.manifest.markers[2].image, null);
  assert.equal(review.manifest.markers[0].comment, 'Visual note');
  assert.equal(review.manifest.markers[1].name, 'Marker 2');
  assert.equal(review.manifest.markers[1].comment, 'First note line\nSecond note line');
  assert.equal(review.manifest.markers[2].comment, 'Range note');
  const tsv = zip.strFromU8(review.files['markers.tsv']); assert.match(tsv, /Marker 2\tFirst note line Second note line/);
  assert.equal(review.manifest.markers[2].endFrame - review.manifest.markers[2].startFrame, 125);
  assert.deepEqual(Object.keys(review.files).sort(), ['images/marker-1.png', 'manifest.json', 'markers.tsv']);
  change(w, 'exportFormat', 'json'); click('exportBtn');
  const text = await new Promise((resolve, reject) => { const r = new w.FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsText(blob); });
  assert.equal(JSON.parse(text).markers[0].annotation, png);
  w.close();
});

test('annotation layers can be created, recolored, moved, deleted and saved as editable data', async () => {
  const w = setup(); await settle(); const d = w.document;
  const painted = [];
  w.HTMLCanvasElement.prototype.getContext = () => ({ clearRect() {}, drawImage() {}, beginPath() {}, moveTo() {}, lineTo() {}, rect() {}, stroke() {}, closePath() {}, fill() {}, save() {}, restore() {}, ellipse() {}, arc() {}, fillText(text) { painted.push(text); } });
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  w.HTMLCanvasElement.prototype.toDataURL = () => png;
  w.HTMLCanvasElement.prototype.setPointerCapture = () => {};
  w.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ left:0, top:0, width:1280, height:720 });
  const video = d.getElementById('video'); video.src = 'blob:video';
  Object.defineProperties(video, { readyState: {value:4}, duration: {value:100}, videoWidth: {value:1920}, videoHeight: {value:1080} });
  d.body.dispatchEvent(new w.KeyboardEvent('keydown', {key:'a', bubbles:true}));
  const canvas = d.getElementById('annotationCanvas');
  const point = (name,x,y) => canvas.dispatchEvent(new w.MouseEvent(name, {clientX:x,clientY:y,button:0,bubbles:true}));
  d.querySelector('[data-tool=text]').click(); assert.equal(d.getElementById('annotationTool').value, 'text');
  point('pointerdown', 100, 200); point('pointerup',100,200);
  assert.match(d.getElementById('layerList').textContent, /1\. text/);
  const popover=d.getElementById('layerColorPopover'), colorButton=d.getElementById('layerColorButton');
  assert.equal(popover.querySelectorAll('.layer-color-cell').length,132);
  colorButton.click(); assert.equal(popover.classList.contains('hidden'),false); assert.equal(colorButton.getAttribute('aria-expanded'),'true');
  const red=popover.querySelector('[data-color="#ff3535"]'); assert.equal(red.getAttribute('aria-pressed'),'true');
  red.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true})); assert.equal(d.activeElement.dataset.color,'#ff9500');
  d.activeElement.click(); assert.equal(d.getElementById('layerColor').value,'#ff9500'); assert.equal(popover.classList.contains('hidden'),true);
  colorButton.click(); d.getElementById('layerColorHex').value='invalid'; d.getElementById('layerColorApply').click(); assert.equal(popover.classList.contains('hidden'),false);
  d.getElementById('layerColorHex').value='#3598ff'; d.getElementById('layerColorHex').dispatchEvent(new w.Event('input')); d.getElementById('layerColorHex').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  assert.equal(d.getElementById('layerColor').value,'#3598ff'); assert.equal(popover.classList.contains('hidden'),true);
  colorButton.click(); d.body.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})); assert.equal(popover.classList.contains('hidden'),true); assert.equal(d.getElementById('modalBackdrop').classList.contains('hidden'),false);
  d.getElementById('layerLabel').value = 'New label'; d.getElementById('layerLabel').dispatchEvent(new w.Event('input')); d.getElementById('layerText').value = 'Fix color'; d.getElementById('layerText').dispatchEvent(new w.Event('input'));
  change(w,'annotationTool','move'); point('pointerdown',100,200); point('pointermove',120,230); point('pointerup',120,230);
  change(w,'annotationTool','ellipse'); point('pointerdown',200,200); point('pointerup',300,300);
  assert.ok(painted.includes('1')); assert.ok(painted.includes('2'));
  assert.equal(d.querySelectorAll('.layer-row').length, 2); d.getElementById('layerDelete').click(); assert.equal(d.querySelectorAll('.layer-row').length,1);
  d.getElementById('saveMarker').click();
  let blob; w.URL.createObjectURL = b => { blob = b; return 'blob:download'; }; w.HTMLAnchorElement.prototype.click = function() {};
  change(w,'exportFormat','json'); d.getElementById('exportBtn').click();
  const text = await new Promise((resolve,reject) => { const r = new w.FileReader(); r.onload = () => resolve(r.result); r.onerror=reject; r.readAsText(blob); });
  const data = JSON.parse(text).markers[0].annotationData;
  let packageBlob; w.URL.createObjectURL = b => { packageBlob = b; return 'blob:download'; }; change(w,'exportFormat','package'); d.getElementById('exportBtn').click();
  const pkg = await new Promise((resolve,reject) => { const r = new w.FileReader(); r.onload=()=>resolve(r.result); r.onerror=reject; r.readAsArrayBuffer(packageBlob); });
  const parsed = require('../premiere/common/review-core.js').parse(new Uint8Array(pkg),require('../vendor/fflate.js')); assert.match(parsed.manifest.markers[0].comment, /1\. Fix color/);
  assert.equal(data.base, png); assert.equal(data.layers.length,1); assert.equal(data.layers[0].text,'New label'); assert.equal(data.layers[0].note,'Fix color'); assert.equal(data.layers[0].color,'#3598ff');
  assert.equal(data.layers[0].points[0].x,120); assert.ok(Math.abs(data.layers[0].points[0].y - 230) < 1e-8);
  w.Image = class { constructor() { this.width=1280; this.height=720; } set src(value) { setTimeout(() => this.onload(), 0); } };
  d.querySelector('.marker .m-actions button').click(); await settle();
  assert.match(d.getElementById('layerList').textContent, /Fix color/);
  d.querySelector('#layerList button').click(); assert.equal(d.getElementById('annotationTool').value, 'move'); assert.equal(d.getElementById('layerColor').value,'#3598ff'); assert.equal(d.querySelector('.layer-color-preview').style.backgroundColor,'rgb(53, 152, 255)'); d.getElementById('layerDelete').click();
  d.getElementById('saveMarker').click();
  w.URL.createObjectURL = b => { blob = b; return 'blob:download'; };
  change(w,'exportFormat','json'); d.getElementById('exportBtn').click();
  const updated = await new Promise((resolve,reject) => { const r = new w.FileReader(); r.onload = () => resolve(r.result); r.onerror=reject; r.readAsText(blob); });
  assert.equal(JSON.parse(updated).markers[0].annotationData.layers.length, 0);
  w.close();
});

test('marker and annotation dialogs can be resized independently and tools use compact icon controls', async () => {
  const w=setup(); await settle(); const d=w.document, video=d.getElementById('video'); video.src='blob:video';
  Object.defineProperties(video,{readyState:{value:4},duration:{value:60},videoWidth:{value:1920},videoHeight:{value:1080}});
  w.HTMLCanvasElement.prototype.getContext=()=>({drawImage(){},clearRect(){}}); w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,iVBORw0KGgo=';
  const modal=d.getElementById('markerModal'); modal.getBoundingClientRect=()=>({width:520,height:400});
  d.getElementById('addBtn').click(); d.getElementById('modalLarger').click();
  assert.equal(modal.style.width,'620px'); assert.equal(modal.style.height,'500px'); d.getElementById('cancelMarker').click();
  d.getElementById('addBtn').click(); assert.equal(modal.style.width,'620px'); d.getElementById('cancelMarker').click();
  d.getElementById('annotateBtn').click(); assert.equal(modal.style.width,'');
  assert.equal(d.getElementById('annotationTool').hidden,true); assert.equal(d.getElementById('annotationText'),null);
  d.querySelector('[data-tool=box]').click(); assert.equal(d.getElementById('annotationTool').value,'box'); assert.equal(d.querySelector('[data-tool=box]').getAttribute('aria-pressed'),'true');
  assert.match(d.querySelector('style').textContent, /#markerModal\.annotation-mode\s*\{\s*width:\s*calc\(100vw - 36px\);\s*height:\s*calc\(100vh - 36px\)/);
  const drawingButton=d.getElementById('annotationColorButton'), popup=d.getElementById('layerColorPopover');
  drawingButton.click(); assert.equal(popup.classList.contains('hidden'),false); assert.equal(popup.querySelectorAll('[data-color]').length,132);
  assert.equal(popup.querySelector('[data-color="#ff3535"]').getAttribute('aria-pressed'),'true');
  popup.querySelector('[data-color="#30c466"]').click(); assert.equal(d.getElementById('annotationColor').value,'#30c466'); assert.equal(d.activeElement,drawingButton);
  drawingButton.click(); d.getElementById('layerColorHex').value='#123abc'; d.getElementById('layerColorApply').click(); assert.equal(d.getElementById('annotationColor').value,'#123abc');
  drawingButton.click(); d.body.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})); assert.equal(popup.classList.contains('hidden'),true); assert.equal(d.activeElement,drawingButton);
  d.getElementById('modalLarger').click(); d.getElementById('cancelMarker').click(); d.getElementById('annotateBtn').click(); assert.equal(modal.style.width,'620px');
  d.getElementById('cancelMarker').click(); w.close();
});

test('annotation zoom and hand pan preserve image coordinates and do not create layers', async () => {
  const w=setup(); await settle(); const d=w.document, canvas=d.getElementById('annotationCanvas'), video=d.getElementById('video');
  video.src='blob:video'; Object.defineProperties(video,{readyState:{value:4},duration:{value:60},videoWidth:{value:1280},videoHeight:{value:720}});
  w.HTMLCanvasElement.prototype.getContext=()=>({drawImage(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},closePath(){},fill(){},save(){},restore(){},arc(){},fillText(){}});
  w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,iVBORw0KGgo='; canvas.setPointerCapture=()=>{};
  Object.defineProperties(canvas,{offsetWidth:{value:640},offsetHeight:{value:360}});
  canvas.getBoundingClientRect=()=>{ const m=canvas.style.transform.match(/translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([-\d.]+)\)/), x=m?Number(m[1]):0, y=m?Number(m[2]):0, z=m?Number(m[3]):1; return {left:320-320*z+x,top:180-180*z+y,width:640*z,height:360*z}; };
  d.getElementById('annotateBtn').click();
  const point=(name,x,y)=>canvas.dispatchEvent(new w.MouseEvent(name,{clientX:x,clientY:y,button:0,bubbles:true}));
  d.getElementById('annotationZoomIn').click(); assert.equal(d.getElementById('annotationZoomLevel').textContent,'150%');
  d.querySelector('[data-tool=pan]').click(); point('pointerdown',300,150); point('pointermove',200,120); point('pointerup',200,120);
  assert.equal(canvas.style.transform,'translate(-100px, -30px) scale(1.5)'); assert.equal(d.querySelectorAll('.layer-row').length,0);
  d.querySelector('[data-tool=arrow]').click(); point('pointerdown',200,120); point('pointerup',250,150); assert.equal(d.querySelectorAll('.layer-row').length,1);
  d.getElementById('saveMarker').click(); let blob; w.URL.createObjectURL=b=>{blob=b;return 'blob:x'};w.HTMLAnchorElement.prototype.click=function(){};
  change(w,'exportFormat','json');d.getElementById('exportBtn').click(); const raw=await new Promise((resolve,reject)=>{const r=new w.FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsText(blob)});
  const layers=JSON.parse(raw).markers[0].annotationData.layers; assert.equal(layers.length,1); assert.equal(layers[0].tool,'arrow');
  assert.ok(Math.abs(layers[0].points[0].x-613.3333333333)<1e-6); assert.ok(Math.abs(layers[0].points[0].y-320)<1e-6);
  d.getElementById('annotateBtn').click(); assert.equal(d.getElementById('annotationZoomLevel').textContent,'100%');
  for(let i=0;i<10;i++)d.getElementById('annotationZoomIn').click(); assert.equal(d.getElementById('annotationZoomLevel').textContent,'800%'); assert.equal(d.getElementById('annotationZoomIn').disabled,true);
  d.getElementById('annotationZoomFit').click();assert.match(canvas.style.transform,/translate\(0px(?:, 0px)?\) scale\(1\)/); assert.equal(d.getElementById('annotationZoomOut').disabled,true);
  d.getElementById('cancelMarker').click(); w.close();
});

test('user-authored marker and annotation text uses automatic direction and survives export', async () => {
  const w=setup(); await settle(); const d=w.document, video=d.getElementById('video');
  for (const id of ['mTitle','mNote','layerLabel','layerText']) assert.equal(d.getElementById(id).getAttribute('dir'),'auto');
  assert.notEqual(d.getElementById('mStart').getAttribute('dir'),'auto');
  video.src='blob:video'; Object.defineProperties(video,{readyState:{value:4},duration:{value:60},videoWidth:{value:1280},videoHeight:{value:720}});
  const draws=[]; const context={drawImage(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},closePath(){},fill(){},save(){},restore(){},arc(){},fillText(text){draws.push([text,this.direction]);}};
  w.HTMLCanvasElement.prototype.getContext=()=>context; w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,iVBORw0KGgo=';
  w.HTMLCanvasElement.prototype.setPointerCapture=()=>{}; w.HTMLCanvasElement.prototype.getBoundingClientRect=()=>({left:0,top:0,width:1280,height:720});
  const original=w.getComputedStyle.bind(w); w.getComputedStyle=el=>el.tagName==='SPAN' && el.dir==='auto' && el.style.visibility==='hidden' ? {direction:/^[\u0600-\u06ff]/.test(el.textContent)?'rtl':'ltr'} : original(el);
  d.getElementById('annotateBtn').click(); d.querySelector('[data-tool=text]').click(); const canvas=d.getElementById('annotationCanvas');
  for(const name of ['pointerdown','pointerup']) canvas.dispatchEvent(new w.MouseEvent(name,{button:0,clientX:300,clientY:300,bubbles:true}));
  const input=d.getElementById('layerLabel'); input.value='مرحبا بالعالم'; input.dispatchEvent(new w.Event('input')); assert.ok(draws.some(([text,dir])=>text==='مرحبا بالعالم' && dir==='rtl'));
  d.getElementById('mTitle').value='عنوان'; d.getElementById('mNote').value='ملاحظة مع English 123'; d.getElementById('saveMarker').click();
  assert.equal(d.querySelector('.m-name').dir,'auto'); assert.equal(d.querySelector('.m-note').dir,'auto');
  let blob;w.URL.createObjectURL=b=>{blob=b;return 'blob:export'};w.HTMLAnchorElement.prototype.click=function(){};change(w,'exportFormat','json');d.getElementById('exportBtn').click();
  const raw=await new Promise((resolve,reject)=>{const r=new w.FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsText(blob)}); const item=JSON.parse(raw).markers[0];
  assert.equal(item.title,'عنوان'); assert.equal(item.note,'ملاحظة مع English 123'); assert.equal(item.annotationData.layers[0].text,'مرحبا بالعالم'); w.close();
});

test('annotation divider resizes fields with pointer and keyboard, respects limits and remembers preference', async () => {
  const w=setup(); await settle(); const d=w.document, video=d.getElementById('video'); video.src='blob:video';
  Object.defineProperties(video,{readyState:{value:4},duration:{value:60},videoWidth:{value:1920},videoHeight:{value:1080}});
  w.HTMLCanvasElement.prototype.getContext=()=>({drawImage(){},clearRect(){}}); w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,iVBORw0KGgo=';
  const layout=d.querySelector('.marker-modal-content'), fields=d.getElementById('markerFields'), frame=d.getElementById('annotationSection'), divider=d.getElementById('annotationDivider');
  let width=1200, rtl=false;
  layout.getBoundingClientRect=()=>({width,left:0,right:width});
  fields.getBoundingClientRect=()=>{const desired=parseInt(layout.style.getPropertyValue('--annotation-fields-width'))||340, actual=Math.max(260,Math.min(width-336,desired));return {width:actual,left:rtl?0:width-actual,right:rtl?actual:width};};
  frame.getBoundingClientRect=()=>({left:rtl?500:0});
  divider.setPointerCapture=()=>{};
  function pointer(type,x,id=1) { const event=new w.MouseEvent(type,{bubbles:true,button:0,clientX:x}); Object.defineProperty(event,'pointerId',{value:id}); divider.dispatchEvent(event); }
  d.getElementById('annotateBtn').click(); assert.equal(divider.getAttribute('role'),'separator'); assert.equal(divider.getAttribute('aria-controls'),'markerFields');
  pointer('pointerdown',860); pointer('pointermove',760); pointer('pointerup',760); assert.equal(layout.style.getPropertyValue('--annotation-fields-width'),'440px');
  assert.equal(w.localStorage.getItem('markernote:annotation-fields-width'),'440'); assert.equal(divider.getAttribute('aria-valuenow'),'440');
  pointer('pointerdown',760); pointer('pointermove',-1000); pointer('pointercancel',-1000); assert.equal(layout.style.getPropertyValue('--annotation-fields-width'),'864px');
  divider.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Home',bubbles:true,cancelable:true})); assert.equal(layout.style.getPropertyValue('--annotation-fields-width'),'260px');
  divider.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true,cancelable:true})); assert.equal(layout.style.getPropertyValue('--annotation-fields-width'),'270px');
  rtl=true; divider.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',shiftKey:true,bubbles:true,cancelable:true})); assert.equal(layout.style.getPropertyValue('--annotation-fields-width'),'320px');
  rtl=false; divider.dispatchEvent(new w.KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true})); assert.equal(layout.style.getPropertyValue('--annotation-fields-width'),'864px');
  width=900; w.dispatchEvent(new w.Event('resize')); assert.equal(fields.getBoundingClientRect().width,564); assert.equal(layout.style.getPropertyValue('--annotation-fields-width'),'864px');
  width=1200; w.dispatchEvent(new w.Event('resize')); assert.equal(fields.getBoundingClientRect().width,864);
  d.getElementById('cancelMarker').click(); d.getElementById('addBtn').click(); assert.equal(d.getElementById('markerModal').classList.contains('annotation-mode'),false); d.getElementById('cancelMarker').click();
  d.getElementById('annotateBtn').click(); assert.equal(layout.style.getPropertyValue('--annotation-fields-width'),'864px');
  change(w,'languageSelect','ar'); assert.notEqual(divider.getAttribute('aria-label'),'Resize annotation panels');
  const css=d.querySelector('style').textContent; assert.match(css,/@container markerDialog \(max-width: 800px\)[\s\S]*?\.annotation-divider \{ display: none; \}/);
  w.close();
});


test('annotation divider restores saved width on startup and ignores invalid stored values', async () => {
  let w=setup(null, {'markernote:annotation-fields-width':'520'}); await settle();
  assert.equal(w.document.querySelector('.marker-modal-content').style.getPropertyValue('--annotation-fields-width'),'520px'); w.close();
  w=setup(null, {'markernote:annotation-fields-width':'Infinity'}); await settle();
  assert.equal(w.document.querySelector('.marker-modal-content').style.getPropertyValue('--annotation-fields-width'),'340px'); w.close();
});

function dropFiles(w, files, items = []) {
  const event = new w.Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: { files, items } });
  w.document.body.dispatchEvent(event);
  assert.equal(event.defaultPrevented, true);
}

test('desktop drop opens and reopens the saved project, and failures leave it untouched', async () => {
  const projects = new Map();
  const video = { name: 'clip.mov', size: 123, lastModified: 44, path: '/Users/test/clip.mov', src: 'markernote://video/clip' };
  let result = video, calls = 0;
  const desktop = {
    listProjects: async () => [...projects.values()],
    saveProject: async p => { projects.set(p.id, structuredClone(p)); return structuredClone(p); },
    deleteProject: async () => {}, pickVideo: async () => null, openVideo: async () => video,
    openDroppedVideo: () => { calls++; return result instanceof Error ? Promise.reject(result) : Promise.resolve(result); }
  };
  const w = setup(desktop); await settle();
  const d = w.document, file = new w.File(['data'], 'clip.mov', { type: 'video/quicktime' });
  dropFiles(w, [file]); await settle();
  assert.equal(calls, 1); assert.equal(d.getElementById('video').src, video.src);
  assert.equal(projects.size, 1); assert.equal([...projects.values()][0].videoPath, video.path);
  Object.defineProperty(d.getElementById('video'), 'readyState', { value: 4 });
  Object.defineProperty(d.getElementById('video'), 'duration', { value: 100 });
  d.getElementById('addBtn').click(); d.getElementById('mTitle').value = 'Keep this note'; d.getElementById('saveMarker').click();
  d.getElementById('saveBtn').click(); await settle();
  assert.equal([...projects.values()][0].markers.length, 1);
  dropFiles(w, [file]); await settle();
  assert.equal(projects.size, 1); assert.match(d.querySelector('.marker').textContent, /Keep this note/);
  for (const failure of [null, new Error('IPC failure')]) {
    result = failure; dropFiles(w, [file]); await settle();
    assert.match(d.getElementById('toast').textContent, /Could not open the dropped video/);
    assert.equal(d.getElementById('video').src, video.src);
    assert.equal([...projects.values()][0].markers.length, 1);
  }
  const before = calls;
  dropFiles(w, [file, file]); assert.match(d.getElementById('toast').textContent, /one video/);
  d.getElementById('projectsBtn').click(); dropFiles(w, [file]);
  assert.match(d.getElementById('toast').textContent, /Close the dialog/); assert.equal(calls, before);
  w.close();
});

test('a slow desktop drop cannot override a newer drop', async () => {
  const projects = new Map(); let resolveFirst, count = 0;
  const video = name => ({ name: name + '.mp4', size: 10, lastModified: 1, path: '/' + name + '.mp4', src: 'markernote://video/' + name });
  const desktop = { listProjects: async () => [...projects.values()], saveProject: async p => { projects.set(p.id, structuredClone(p)); return p; },
    openDroppedVideo: () => ++count === 1 ? new Promise(r => { resolveFirst = r; }) : Promise.resolve(video('new')) };
  const w = setup(desktop); await settle();
  const file = new w.File(['x'], 'clip.mp4', { type: 'video/mp4' });
  dropFiles(w, [file]); dropFiles(w, [file]); await settle();
  resolveFirst(video('old')); await settle();
  assert.equal(w.document.getElementById('video').src, 'markernote://video/new');
  assert.equal(projects.size, 1); w.close();
});

test('a pending desktop drop does not replace a project while a dialog is open', async () => {
  const projects = new Map(); let finish;
  const desktop = { listProjects: async () => [], saveProject: async p => { projects.set(p.id, p); return p; },
    openDroppedVideo: () => new Promise(r => { finish = r; }) };
  const w = setup(desktop); await settle();
  dropFiles(w, [new w.File(['x'], 'clip.mp4')]);
  w.document.getElementById('projectsBtn').click();
  finish({ name: 'clip.mp4', size: 1, lastModified: 1, path: '/clip.mp4', src: 'markernote://video/clip' });
  await settle();
  assert.equal(projects.size, 0);
  assert.match(w.document.getElementById('toast').textContent, /Close the dialog/);
  w.close();
});

test('browser drop captures a file handle during the event and restores the project', async () => {
  const w = setup(); await settle();
  const file = new w.File(['video'], 'browser.mp4', { type: 'video/mp4', lastModified: 44 });
  let captured = false;
  // Real browser file handles are structured-cloneable; this mock preserves the
  // handle object (which fake-indexeddb cannot clone because it has methods).
  const handles = new Map();
  w.indexedDB = { open() {
    const req = {};
    const db = { close() {}, transaction() {
      const tx = {};
      tx.objectStore = () => ({
        get(key) { const r = {}; setTimeout(() => { r.result = handles.get(key); r.onsuccess?.(); tx.oncomplete?.(); }, 0); return r; },
        put(value, key) { handles.set(key, value); const r = {}; setTimeout(() => { r.onsuccess?.(); tx.oncomplete?.(); }, 0); return r; },
        delete(key) { handles.delete(key); const r = {}; setTimeout(() => { r.onsuccess?.(); tx.oncomplete?.(); }, 0); return r; }
      });
      return tx;
    } };
    setTimeout(() => { req.result = db; req.onsuccess?.(); }, 0); return req;
  } };
  const handle = { kind: 'file', queryPermission: async () => 'granted', getFile: async () => file };
  dropFiles(w, [file], [{ getAsFileSystemHandle() { captured = true; return Promise.resolve(handle); } }]);
  assert.equal(captured, true); await settle();
  assert.match(w.document.getElementById('fileName').textContent, /browser.mp4/);
  w.confirm = () => { throw new Error('should not need relink'); };
  w.document.getElementById('projectsBtn').click(); w.document.querySelector('.project-actions button').click(); await settle();
  assert.match(w.document.getElementById('fileName').textContent, /browser.mp4/);
  assert.equal(Object.keys(JSON.parse(w.localStorage.getItem('markernote:v2:projects'))).length, 1);
  w.close();
});
