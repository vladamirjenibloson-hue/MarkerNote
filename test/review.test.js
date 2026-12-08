'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const zip = require('../vendor/fflate.js');
const core = require('../premiere/common/review-core.js');
const png = Uint8Array.from([137,80,78,71,13,10,26,10]);
const marker = (id, startFrame, endFrame, image = null) => ({ id, startFrame, endFrame, image, name: id, comment: 'note', color: 4, type: 'Comment', timecode: '01:00:10:00' });
const manifest = (markers) => ({format:'MarkerNote review package', version:1, fps:25, fpsKey:'25', video:'test.mp4', markers});
function packageZip(m, extra = {}) { return zip.zipSync({ 'manifest.json': zip.strToU8(JSON.stringify(m)), 'markers.tsv': zip.strToU8(''), ...extra }); }
test('review ZIP parser validates package and refuses unsafe paths, duplicates and malformed markers', () => {
  const m = manifest([marker('one',90000,90000,'images/marker-1.png')]);
  assert.equal(core.parse(packageZip(m, {'images/marker-1.png':png}), zip).manifest.markers[0].id, 'one');
  assert.throws(() => core.parse(packageZip(m, {'../escape':png}), zip), /Unsafe/);
  assert.throws(() => core.parse(packageZip(manifest([marker('x', 100, 99)])), zip), /Invalid marker/);
  assert.throws(() => core.parse(packageZip(manifest([marker('x', 1, 1),marker('x', 2, 2)])), zip), /Invalid marker/);
  assert.throws(() => core.parse(packageZip(manifest([marker('x', 1, 2, 'images/marker-1.png')]), {'images/marker-1.png':png}), zip), /Invalid marker image/);
  assert.throws(() => core.parse(Uint8Array.from([1,2,3]), zip), /ZIP/);
});

test('UXP adapter imports with sequence offset, avoids duplicates and collisions, and jumps to moved markers', async () => {
  let items = [], lastJump = null, locked = false;
  const seq = { guid:'seq', getZeroPoint: async () => ({ seconds:3600 }), getTimebase: async () => String(254016000000 / 25), setPlayerPosition: async t => { lastJump = t.seconds; return true; } };
  const group = {
    getMarkers: () => items,
    createAddMarkerAction(name, type, start, duration, comments) { assert.equal(locked,true); return () => { const m = { name, type, start, duration, comments, color:0, getStart() {return this.start;}, getComments(){return this.comments;}, createSetColorByIndexAction(color) { return () => { this.color = color; }; } }; items.push(m); }; }
  };
  const project = { guid:'project', getActiveSequence: async () => seq, lockedAccess: fn => {locked=true; try{fn();}finally{locked=false;}}, executeTransaction: cb => { const actions=[]; cb({addAction: a => actions.push(a)}); actions.forEach(a=>a()); return true; } };
  const ppro = { Project:{getActiveProject:async()=>project}, Markers:{getMarkers:async()=>group}, TickTime:{createWithSeconds:seconds=>({seconds})} };
  const window = {}; const ctx = { window, require: name => name === 'premierepro' ? ppro : name === 'uxp' ? {} : name === './review-core.js' ? core : zip, console };
  vm.runInNewContext(fs.readFileSync('premiere/uxp/host.js','utf8'),ctx);
  const review = manifest([marker('one',90250,90375),marker('two',90500,90500)]);
  assert.match(await window.MNHost.importMarkers(review,()=>{}), /Imported 2/);
  assert.equal(items[0].start.seconds, 10); assert.equal(items[0].duration.seconds, 5); assert.equal(items[0].color, 4);
  assert.match(await window.MNHost.importMarkers(review,()=>{}), /already linked 2/);
  items[0].start.seconds = 12; await window.MNHost.jump(review.markers[0]); assert.equal(lastJump,12);
  items.push({getStart:()=>({seconds:40}),getComments:()=>''});
  assert.match(await window.MNHost.importMarkers(manifest([marker('three',91000,91000)]),()=>{}), /collisions 1/);
  const wrong = manifest([marker('x',90010,90010)]); wrong.fps = 24;
  await assert.rejects(window.MNHost.importMarkers(wrong,()=>{}), /frame rate/);
});

test('CEP host bridge creates range, prevents collision and locates moved marker', () => {
  const items=[];
  const group = { getFirstMarker:()=>items[0]||null, getNextMarker:m=>items[items.indexOf(m)+1]||null, createMarker:t=>{ const m={start:{seconds:t,ticks:String(t*254016000000)},comments:'',setColorByIndex(c){this.color=c},setTypeAsComment(){},setTypeAsChapter(){},setTypeAsSegmentation(){},setTypeAsWebLink(){}};items.push(m);return m;} };
  let jump; const sequence={sequenceID:'s1',zeroPoint:String(3600*254016000000),timebase:String(254016000000/25),markers:group,setPlayerPosition:t=>{jump=t;return true}};
  const context={app:{project:{activeSequence:sequence}}}; vm.runInNewContext(fs.readFileSync('premiere/cep/jsx/host.jsx','utf8'),context);
  const m=marker('one',90250,90375);
  assert.equal(context.MN_add('s1',m,10,5),'OK'); assert.equal(items[0].end,15);
  assert.equal(context.MN_add('s1',m,10,5),'SKIP');
  assert.equal(context.MN_add('s1',marker('two',0,0),10,0),'COLLISION');
  items[0].start.ticks='123'; assert.equal(context.MN_jump('one'),'OK'); assert.equal(jump,'123');
  assert.match(context.MN_add('other',m,20,0),/ERROR/);
});

test('review panel opens annotated image on row click and jumps through host', async () => {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'), {runScripts:'outside-only'});
  const w = dom.window; let jumped;
  w.MNZip = zip; w.MarkerNoteReview = core;
  w.MNHost = { jump: async item => { jumped = item.id; }, importMarkers: async () => 'ok', open: async () => null };
  w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));
  await w.MNLoadReview(packageZip(manifest([marker('visual', 10, 10, 'images/marker-1.png'), marker('plain', 20, 20)]), {'images/marker-1.png': png}));
  w.document.querySelector('.marker').click();
  assert.equal(w.document.getElementById('image').hidden, false);
  assert.match(w.document.getElementById('image').src, /^data:image\/png;base64,/);
  w.document.getElementById('jump').click(); await new Promise(r => setTimeout(r, 0));
  assert.equal(jumped, 'visual');
  w.document.querySelectorAll('.marker')[1].click();
  assert.equal(w.document.getElementById('image').hidden, true);
  w.close();
});

test('compact review menu, search, and import preserve selection and report errors', async () => {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'), {runScripts:'outside-only'});
  const w = dom.window, d = w.document; let imports = 0, opens = 0;
  const bytes = packageZip(manifest([marker('visual', 10, 10, 'images/marker-1.png'), marker('plain', 20, 20)]), {'images/marker-1.png': png});
  w.MNZip = zip; w.MarkerNoteReview = core;
  w.MNHost = { open: async () => { opens++; return bytes; }, importMarkers: async () => { imports++; throw Error('wrong sequence'); }, jump: async () => {} };
  w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));
  assert.equal(d.getElementById('emptyState').hidden, false);
  assert.equal(d.getElementById('import').disabled, true);
  d.getElementById('menuToggle').click();
  assert.equal(d.getElementById('actionMenu').hidden, false);
  d.dispatchEvent(new w.KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
  assert.equal(d.getElementById('actionMenu').hidden, true);
  assert.equal(d.activeElement.id, 'menuToggle');
  d.getElementById('openEmpty').click(); await new Promise(r => setTimeout(r, 0));
  assert.equal(opens, 1); assert.equal(d.getElementById('reviewWorkspace').hidden, false);
  assert.equal(d.getElementById('import').disabled, false);
  d.querySelector('.marker').click();
  assert.equal(d.activeElement.classList.contains('selected'), true);
  const search = d.getElementById('search'); search.value = 'plain'; search.dispatchEvent(new w.Event('input'));
  assert.equal(d.querySelectorAll('.marker').length, 1);
  assert.equal(d.getElementById('markerCount').textContent, '1');
  assert.equal(d.getElementById('image').hidden, false);
  search.value = 'not found'; search.dispatchEvent(new w.Event('input'));
  assert.equal(d.getElementById('noResults').hidden, false);
  d.getElementById('menuToggle').click(); d.getElementById('import').click(); await new Promise(r => setTimeout(r, 0));
  assert.equal(imports, 1); assert.equal(d.getElementById('actionMenu').hidden, true);
  assert.match(d.getElementById('status').textContent, /wrong sequence/);
  assert.equal(d.getElementById('import').disabled, false);
  w.close();
});

test('each deployable panel contains current shared validation and UI', () => {
  for (const panel of ['cep','uxp']) {
    for (const name of ['panel.js','panel.css','review-core.js'])
      assert.equal(fs.readFileSync(`premiere/${panel}/${name}`,'utf8'),fs.readFileSync(`premiere/common/${name}`,'utf8'));
    assert.equal(fs.readFileSync(`premiere/${panel}/fflate.js`,'utf8'),fs.readFileSync('vendor/fflate.js','utf8'));
  }
});

test('Premiere release ZIP contains both self-contained panels and setup guide', () => {
  const os = require('node:os'), path = require('node:path'), child = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markernote-extension-'));
  try {
    const output = path.join(dir, 'panels.zip');
    child.execFileSync(process.execPath, ['scripts/package-premiere.js', output]);
    const files = zip.unzipSync(new Uint8Array(fs.readFileSync(output)));
    for (const name of ['README.md', 'cep/CSXS/manifest.xml', 'cep/jsx/host.jsx', 'cep/fflate.js', 'cep/fflate-LICENSE.txt', 'uxp/manifest.json', 'uxp/host.js', 'uxp/fflate.js', 'uxp/fflate-LICENSE.txt', 'common/review-core.js']) {
      assert.ok(files['MarkerNote-Premiere/' + name], `missing ${name}`);
      assert.deepEqual(Buffer.from(files['MarkerNote-Premiere/' + name]), fs.readFileSync('premiere/' + name));
    }
  } finally { fs.rmSync(dir, { recursive:true, force:true }); }
});
