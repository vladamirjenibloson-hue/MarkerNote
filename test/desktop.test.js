'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { Readable } = require('node:stream');

test('desktop project persistence and ranged video access', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'markernote-test-'));
  const handlers = {}, protocols = {};
  let selected = '';
  const electron = {
    app: { whenReady: () => Promise.resolve(), getPath: () => root, on() {}, quit() {} },
    BrowserWindow: class { constructor() { this.webContents = { setWindowOpenHandler() {}, on() {} }; } loadFile() {} },
    dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [selected] }) },
    ipcMain: { handle: (name, fn) => { handlers[name] = fn; } },
    protocol: { registerSchemesAsPrivileged() {}, handle: (name, fn) => { protocols[name] = fn; } }
  };
  const src = await fs.readFile('desktop/main.js', 'utf8');
  vm.runInNewContext(src, { require: id => id === 'electron' ? electron : require(id), __dirname: path.resolve('desktop'), Response, URL, process, console });
  await new Promise(resolve => setImmediate(resolve));
  try {
    selected = path.join(root, 'video.mp4');
    await fs.writeFile(selected, '0123456789');
    const video = await handlers['video:pick']();
    assert.equal(video.path, selected);
    const response = await protocols.markernote(new Request(video.src, { headers: { Range: 'bytes=2-5' } }));
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('access-control-allow-origin'), '*');
    assert.equal(response.headers.get('content-range'), 'bytes 2-5/10');
    assert.equal(await response.text(), '2345');
    assert.equal((await protocols.markernote(new Request(video.src, { headers: { Range: 'bytes=100-' } }))).status, 416);
    assert.equal((await protocols.markernote(new Request('markernote://video/not-a-token'))).status, 404);
    const project = { id: 'one', folder: 'clip', videoPath: video.path, videoName: video.name };
    await handlers['projects:save'](null, project, 'markers');
    assert.equal((await handlers['projects:list']()).length, 1);
    assert.equal(await fs.readFile(path.join(root, 'MarkerNote/output/clip/markers.tsv'), 'utf8'), 'markers');
    await assert.rejects(handlers['projects:save'](null, { ...project, folder: '../bad' }, ''));
    await assert.rejects(handlers['projects:delete'](null, { ...project, id: 'wrong' }));
    await handlers['projects:delete'](null, project);
    assert.equal((await handlers['projects:list']()).length, 0);
    assert.equal(await handlers['video:open'](null, path.join(root, 'missing')), null);
    assert.equal(await handlers['video:open'](null, root), null);
    assert.equal(await handlers['video:open'](null, 'relative.mp4'), null);
    assert.equal((await handlers['video:open'](null, selected)).path, selected);
    assert.equal(await fs.readFile(selected, 'utf8'), '0123456789');
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('preload captures dropped native paths in the isolated world and consumes them once', async () => {
  const listeners = {}, calls = []; let bridge;
  const electron = {
    contextBridge: { exposeInMainWorld: (_name, value) => { bridge = value; } },
    ipcRenderer: { invoke: (...args) => { calls.push(args); return Promise.resolve({ path: args[1] }); } },
    webUtils: { getPathForFile: file => { if (file.invalid) throw Error('invalid'); return file.nativePath || ''; } }
  };
  const window = { addEventListener: (type, fn, capture) => { assert.equal(capture, true); listeners[type] = fn; } };
  const src = await fs.readFile('desktop/preload.js', 'utf8');
  vm.runInNewContext(src, { window, require: id => id === 'electron' ? electron : require(id) });
  const drop = files => listeners.drop({ dataTransfer: { files } });
  drop([{ nativePath: '/Users/test/clip.mov' }]);
  assert.equal((await bridge.openDroppedVideo()).path, '/Users/test/clip.mov');
  assert.deepEqual(calls, [['video:open', '/Users/test/clip.mov']]);
  assert.equal(await bridge.openDroppedVideo(), null);
  drop([{ nativePath: '' }]); assert.equal(await bridge.openDroppedVideo(), null);
  drop([{ invalid: true }]); assert.equal(await bridge.openDroppedVideo(), null);
  drop([{ nativePath: '/old.mov' }]); drop([{ nativePath: '/one.mov' }, { nativePath: '/two.mov' }]);
  assert.equal(await bridge.openDroppedVideo(), null);
  assert.equal(calls.length, 1);
});
