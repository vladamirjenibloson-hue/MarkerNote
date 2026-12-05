'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const { IDBFactory } = require('fake-indexeddb');
const html = fs.readFileSync('index.html', 'utf8');
const appScript = html.match(/<script>\s*\(\(\) => \{[\s\S]*?<\/script>/)[0].replace(/^<script>/, '').replace(/<\/script>$/, '');
const i18n = fs.readFileSync('i18n.js', 'utf8');
const settle = () => new Promise(resolve => setTimeout(resolve, 30));
function setup(desktop) {
  const dom = new JSDOM(html, { url: 'http://localhost:8081', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.requestAnimationFrame = () => 1;
  w.indexedDB = new IDBFactory();
  w.fetch = async () => { throw new Error('offline'); };
  w.URL.createObjectURL = () => 'blob:video'; w.URL.revokeObjectURL = () => {};
  w.HTMLMediaElement.prototype.pause = function() {};
  w.HTMLMediaElement.prototype.play = function() { return Promise.resolve(); };
  w.confirm = () => true;
  if (desktop) w.markerNoteDesktop = desktop;
  w.eval(i18n); w.eval(appScript);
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
