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
// Simple test hosts report successful imports like the real CEP/UXP adapters.
async function chooseReview(d, choice='choiceMerge') { await new Promise(r=>setTimeout(r,2)); assert.equal(d.getElementById('reviewChoice').hidden,false); d.getElementById(choice).click(); await new Promise(r=>setTimeout(r,10)); }
function attachReports(host) {
  if (!host || !host.importMarkers || host.importMarkers.length >= 4) return;
  const original=host.importMarkers;
  host.importMarkers=async (manifest,status,binding,report)=>{const result=await original(manifest,status,binding); if(report) manifest.markers.forEach(m=>report(m,'linked')); return result;};
}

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
  await assert.rejects(window.MNHost.importMarkers(review,()=>{}, {project:'other',sequence:'seq'}), /changed/); assert.equal(items.length,0);
  assert.match(await window.MNHost.importMarkers(review,()=>{}, {project:'project',sequence:'seq'}), /Imported 2/);
  assert.equal(items[0].start.seconds, 10); assert.equal(items[0].duration.seconds, 5); assert.equal(items[0].color, 4); assert.match(items[0].comments, /^note\n\[MarkerNote:one\]/);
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
  assert.equal(context.MN_add('s1',m,10,5),'OK'); assert.equal(items[0].end,15); assert.match(items[0].comments, /^note\n\[MarkerNote:one\]/);
  assert.equal(context.MN_add('s1',m,10,5),'SKIP');
  assert.equal(context.MN_add('s1',marker('two',0,0),10,0),'COLLISION');
  items[0].start.ticks='123'; assert.equal(context.MN_jump('one'),'OK'); assert.equal(jump,'123');
  assert.match(context.MN_add('other',m,20,0),/ERROR/);
  context.app.project.documentID='p'; assert.match(context.MN_add('s1',marker('three',0,0),20,0,'other'),/changed/); assert.equal(items.length,1);
});

test('review panel opens annotated image on row click and jumps through host', async () => {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'), {runScripts:'outside-only'});
  const w = dom.window; let jumped;
  w.MNZip = zip; w.MarkerNoteReview = core;
  w.MNHost = { jump: async item => { jumped = item.id; }, context: async () => ({project:'p',sequence:'s'}), importMarkers: async () => 'ok', open: async () => null };
  attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));
  await w.MNLoadReview(packageZip(manifest([marker('visual', 10, 10, 'images/marker-1.png'), marker('plain', 20, 20)]), {'images/marker-1.png': png}));
  w.document.getElementById('import').click(); await new Promise(r => setTimeout(r, 0));
  w.document.querySelector('.marker').click();
  assert.equal(w.document.getElementById('image').hidden, false);
  assert.match(w.document.getElementById('image').src, /^data:image\/png;base64,/);
  await new Promise(r => setTimeout(r, 0)); assert.equal(jumped, 'visual');
  const icon = w.document.querySelector('.marker.selected [data-action=jump]');
  icon.dispatchEvent(new w.MouseEvent('mouseenter')); assert.equal(w.document.getElementById('iconTooltip').textContent, 'Jump to marker'); assert.equal(w.document.getElementById('iconTooltip').hidden, false);
  icon.dispatchEvent(new w.MouseEvent('mouseleave')); assert.equal(w.document.getElementById('iconTooltip').hidden, true);
  icon.click(); await new Promise(r => setTimeout(r, 0)); assert.equal(jumped, 'visual');
  w.document.querySelectorAll('.marker')[1].click();
  assert.equal(w.document.getElementById('image').hidden, true); assert.equal(w.document.getElementById('imageFrame').hidden, true); assert.equal(w.document.getElementById('noImage'),null);
  await new Promise(r => setTimeout(r, 0)); assert.equal(jumped, 'plain');
  w.close();
});

test('compact review menu, search, and import preserve selection and report errors', async () => {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'), {runScripts:'outside-only'});
  const w = dom.window, d = w.document; let imports = 0, opens = 0;
  const bytes = packageZip(manifest([marker('visual', 10, 10, 'images/marker-1.png'), marker('plain', 20, 20)]), {'images/marker-1.png': png});
  w.MNZip = zip; w.MarkerNoteReview = core;
  w.MNHost = { context: async () => ({project:'p',sequence:'s'}), open: async () => { opens++; return bytes; }, importMarkers: async () => { imports++; throw Error('wrong sequence'); }, jump: async () => {} };
  attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));
  assert.equal(d.getElementById('emptyState').hidden, false);
  assert.equal(d.getElementById('import').disabled, true);
  d.getElementById('menuToggle').click();
  assert.equal(d.getElementById('actionMenu').hidden, false);
  d.dispatchEvent(new w.KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
  assert.equal(d.getElementById('actionMenu').hidden, true);
  assert.equal(d.activeElement.id, 'menuToggle');
  d.getElementById('openEmpty').click(); await new Promise(r => setTimeout(r, 0));
  assert.equal(opens, 1); assert.equal(imports, 1); assert.match(d.getElementById('status').textContent, /Review loaded, but import stopped/); assert.equal(d.getElementById('reviewWorkspace').hidden, false);
  assert.equal(d.getElementById('import').disabled, false);
  d.querySelector('.marker').click();
  assert.equal(d.activeElement.classList.contains('marker-main'), true);
  const search = d.getElementById('search'); search.value = 'plain'; search.dispatchEvent(new w.Event('input'));
  assert.equal(d.querySelectorAll('.marker').length, 1);
  assert.equal(d.getElementById('markerCount').textContent, '1');
  assert.equal(d.getElementById('image').hidden, false);
  search.value = 'not found'; search.dispatchEvent(new w.Event('input'));
  assert.equal(d.getElementById('noResults').hidden, false);
  d.getElementById('menuToggle').click(); d.getElementById('import').click(); await new Promise(r => setTimeout(r, 0));
  assert.equal(imports, 2); assert.equal(d.getElementById('actionMenu').hidden, true);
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
    const bytes = fs.readFileSync(output), files = zip.unzipSync(new Uint8Array(bytes));
    const end = bytes.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06])); let offset = bytes.readUInt32LE(end + 16), mode = null;
    while (bytes.readUInt32LE(offset) === 0x02014b50) {
      const nameLength = bytes.readUInt16LE(offset + 28), extraLength = bytes.readUInt16LE(offset + 30), commentLength = bytes.readUInt16LE(offset + 32);
      const name = bytes.subarray(offset + 46, offset + 46 + nameLength).toString();
      if (name.endsWith('/Install-CEP-mac.command')) { assert.equal(bytes.readUInt8(offset + 5), 3); mode = bytes.readUInt32LE(offset + 38) >>> 16; }
      offset += 46 + nameLength + extraLength + commentLength;
    }
    assert.equal(mode & 0o777, 0o755, 'macOS installer should remain executable when extracted');
    for (const name of ['README.md', 'Install-CEP-mac.command', 'Install-CEP-Windows.bat', 'cep/CSXS/manifest.xml', 'cep/jsx/host.jsx', 'cep/fflate.js', 'cep/fflate-LICENSE.txt', 'uxp/manifest.json', 'uxp/host.js', 'uxp/fflate.js', 'uxp/fflate-LICENSE.txt', 'common/review-core.js']) {
      assert.ok(files['MarkerNote-Premiere/' + name], `missing ${name}`);
      assert.deepEqual(Buffer.from(files['MarkerNote-Premiere/' + name]), fs.readFileSync('premiere/' + name));
    }
  } finally { fs.rmSync(dir, { recursive:true, force:true }); }
});

test('review cache restores done state, images fold, and deletion checks binding and persists removals', async () => {
  const { JSDOM } = require('jsdom');
  let saved = null, deletes = [], binding = {project:'p',sequence:'s'};
  const host = {
    saveCache: async data => { saved = {bytes: data.bytes, state: JSON.parse(JSON.stringify(data.state))}; },
    loadCache: async () => saved,
    context: async () => ({...binding}),
    importMarkers: async () => 'Imported',
    deleteMarker: async (expected, item) => { if (expected.project !== binding.project || expected.sequence !== binding.sequence) throw Error('Active project or sequence changed'); deletes.push(item.id); },
    jump: async () => {}, open: async () => null
  };
  const make = async () => {
    const dom = new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'), {runScripts:'outside-only'}), w = dom.window;
    w.MNZip = zip; w.MarkerNoteReview = core; w.MNHost = host; w.confirm = () => true;
    attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8')); await new Promise(r => setTimeout(r, 5)); return w;
  };
  let w = await make(), d = w.document;
  const bytes = packageZip(manifest([marker('visual', 10, 10, 'images/marker-1.png'), marker('plain', 20, 20)]), {'images/marker-1.png': png});
  await w.MNLoadReview(bytes); d.getElementById('import').click(); await new Promise(r => setTimeout(r, 5));
  d.querySelector('.marker').click(); d.getElementById('foldImage').click(); assert.equal(d.getElementById('image').hidden, true);
  d.getElementById('foldImage').click(); assert.equal(d.getElementById('image').hidden, false);
  d.querySelector('.marker.selected [data-action=done]').click(); await new Promise(r => setTimeout(r, 5)); assert.equal(saved.state.done.visual, true); w.close();
  w = await make(); d = w.document; assert.equal(d.querySelectorAll('.marker').length, 2); assert.ok(d.querySelector('.marker.done'));
  binding.sequence = 'other'; d.getElementById('deleteDone').click(); await new Promise(r => setTimeout(r, 5));
  assert.equal(deletes.length, 0); assert.match(d.getElementById('status').textContent, /sequence changed/);
  binding.sequence = 's'; d.getElementById('deleteDone').click(); await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(deletes, ['visual']); assert.equal(d.querySelectorAll('.marker').length, 1); assert.equal(saved.state.deleted.visual, true); w.close();
  w = await make(); assert.equal(w.document.querySelectorAll('.marker').length, 1); w.close();
});

test('CEP deletion is limited to exactly one tagged marker in the bound project and sequence', () => {
  const items = [{comments:'hello\n[MarkerNote:id1]'}, {comments:'untagged'}];
  const group = { getFirstMarker:()=>items[0]||null, getNextMarker:m=>items[items.indexOf(m)+1]||null, deleteMarker:m=>items.splice(items.indexOf(m),1) };
  const sequence = { sequenceID:'s', markers:group };
  const context = { app:{project:{documentID:'p', activeSequence:sequence}} };
  vm.runInNewContext(fs.readFileSync('premiere/cep/jsx/host.jsx','utf8'),context);
  assert.match(context.MN_delete('other','s','id1'), /ERROR/); assert.equal(items.length,2);
  items.push({comments:'[MarkerNote:id1]'}); assert.match(context.MN_delete('p','s','id1'),/exactly one/); assert.equal(items.length,3);
  items.pop(); assert.equal(context.MN_delete('p','s','id1'),'OK'); assert.equal(items.length,1); assert.equal(items[0].comments,'untagged');
});

test('UXP deletion checks the bound sequence and executes a locked action', async () => {
  let items = [{ getComments:()=> '[MarkerNote:id1]' }], locked = false;
  const sequence = {guid:'s'};
  const group = {getMarkers:()=>items, createRemoveMarkerAction:m=>{ assert.equal(locked,true); return () => {items=items.filter(x=>x!==m);}; }};
  const project = {guid:'p',getActiveSequence:async()=>sequence,lockedAccess:fn=>{locked=true;try{fn();}finally{locked=false;}},executeTransaction:fn=>{const actions=[];fn({addAction:a=>actions.push(a)});actions.forEach(a=>a());return true;}};
  const ppro={Project:{getActiveProject:async()=>project},Markers:{getMarkers:async()=>group},TickTime:{}};
  const window={}; vm.runInNewContext(fs.readFileSync('premiere/uxp/host.js','utf8'),{window,require:n=>n==='premierepro'?ppro:n==='uxp'?{}:n==='./review-core.js'?core:zip,console});
  await assert.rejects(window.MNHost.deleteMarker({project:'p',sequence:'wrong'},{id:'id1'}),/sequence changed/); assert.equal(items.length,1);
  await window.MNHost.deleteMarker({project:'p',sequence:'s'},{id:'id1'}); assert.equal(items.length,0);
  await assert.rejects(window.MNHost.deleteMarker({project:'p',sequence:'s'},{id:'id1'}),/exactly one/);
});

test('panel adds at playhead and edits linked notes, restoring local changes', async () => {
  const { JSDOM } = require('jsdom'); let saved = null, updates = [], added = [];
  const host = { saveCache:async data=>{saved={bytes:data.bytes,state:JSON.parse(JSON.stringify(data.state))};},loadCache:async()=>saved,
    context:async()=>({project:'p',sequence:'s'}),importMarkers:async()=> 'Imported',
    addAtPlayhead:async(b,m,fps)=>{added.push({b,m:{...m},fps});return 250;}, updateMarker:async(b,m,name,comment)=>{updates.push({id:m.id,name,comment});}, jump:async()=>{} };
  async function make() {const w=new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window; w.MNZip=zip;w.MarkerNoteReview=core;w.MNHost=host;w.confirm=()=>true;attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));await new Promise(r=>setTimeout(r,5));return w;}
  let w=await make(), d=w.document; await w.MNLoadReview(packageZip(manifest([marker('old',10,10)])));
  d.getElementById('import').click(); await new Promise(r=>setTimeout(r,5));
  d.getElementById('addMarker').click(); d.getElementById('formName').value='New point';d.getElementById('formComment').value='More work';
  d.getElementById('markerForm').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true})); await new Promise(r=>setTimeout(r,5));
  assert.equal(added.length,1); assert.equal(d.querySelectorAll('.marker').length,2); assert.equal(saved.state.added[0].timecode,'00:00:10:00');
  d.querySelector('.marker.selected [data-action=edit]').click(); d.getElementById('formName').value='Changed';
  d.getElementById('markerForm').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true})); await new Promise(r=>setTimeout(r,5));
  assert.equal(updates[0].name,'Changed'); assert.equal(d.getElementById('title').textContent,'Changed'); w.close();
  w=await make(); assert.equal(w.document.querySelectorAll('.marker').length,2); assert.match(w.document.getElementById('list').textContent,/Changed/); w.close();
});

test('CEP adds at playhead, checks collisions, and updates only bound linked markers', () => {
  const items=[];
  const group={getFirstMarker:()=>items[0]||null,getNextMarker:m=>items[items.indexOf(m)+1]||null,createMarker:t=>{const m={start:{seconds:t},setColorByIndex(){},setTypeAsComment(){}};items.push(m);return m;}};
  const seq={sequenceID:'s',zeroPoint:String(3600*254016000000),timebase:String(254016000000/25),markers:group,getPlayerPosition:()=>({seconds:10})};
  const context={app:{project:{documentID:'p',activeSequence:seq}}}; vm.runInNewContext(fs.readFileSync('premiere/cep/jsx/host.jsx','utf8'),context);
  const m=marker('id1',0,0);assert.equal(context.MN_add_at_playhead('p','s',m,25),'OK|90250');
  assert.match(context.MN_add_at_playhead('p','s',marker('other',0,0),25),/already exists/);
  assert.match(context.MN_update('wrong','s','id1','x','y'),/sequence changed/);
  assert.equal(context.MN_update('p','s','id1','Updated','New comment'),'OK');assert.equal(items[0].name,'Updated');assert.match(items[0].comments,/New comment\n\[MarkerNote:id1\]/);
});

test('UXP adds at playhead and edits within locked transactions with binding and collision checks', async () => {
  let items=[],locked=false;
  const seq={guid:'s',getTimebase:async()=>String(254016000000/25),getZeroPoint:async()=>({seconds:3600}),getPlayerPosition:async()=>({seconds:10})};
  const makeMarker=(name,start,comments)=>({name,start,comments,getStart(){return this.start},getComments(){return this.comments},createSetColorByIndexAction(){assert.equal(locked,true);return ()=>{}},createSetNameAction(value){assert.equal(locked,true);return ()=>{this.name=value}},createSetCommentsAction(value){assert.equal(locked,true);return ()=>{this.comments=value}}});
  const group={getMarkers:()=>items,createAddMarkerAction:(name,type,start,duration,comments)=>{assert.equal(locked,true);return ()=>items.push(makeMarker(name,start,comments));}};
  const project={guid:'p',getActiveSequence:async()=>seq,lockedAccess:fn=>{locked=true;try{fn()}finally{locked=false}},executeTransaction:fn=>{const actions=[];fn({addAction:a=>actions.push(a)});actions.forEach(a=>a());return true}};
  const ppro={Project:{getActiveProject:async()=>project},Markers:{getMarkers:async()=>group},TickTime:{createWithSeconds:seconds=>({seconds})}};
  const window={};vm.runInNewContext(fs.readFileSync('premiere/uxp/host.js','utf8'),{window,require:n=>n==='premierepro'?ppro:n==='uxp'?{}:n==='./review-core.js'?core:zip,console});
  const m=marker('id1',0,0), binding={project:'p',sequence:'s'};
  await assert.rejects(window.MNHost.addAtPlayhead({project:'wrong',sequence:'s'},m,25),/sequence changed/);
  assert.equal(await window.MNHost.addAtPlayhead(binding,m,25),90250);
  await assert.rejects(window.MNHost.addAtPlayhead(binding,marker('other',0,0),25),/already exists/);
  await window.MNHost.updateMarker(binding,m,'Changed','New');assert.equal(items[0].name,'Changed');assert.equal(items[0].comments,'New\n[MarkerNote:id1]');
});

test('progress is isolated by active project and sequence and restored on switching', async () => {
  const {JSDOM}=require('jsdom'), cache=new Map(); let active={project:'projectA',sequence:'seqA'}, tick;
  const key=b=>JSON.stringify([b.project,b.sequence]);
  const host={context:async()=>({...active}),loadCache:async b=>cache.get(key(b)) || null,
    saveCache:async value=>{const b=value.state.binding || value.state.cacheBinding; if(b) cache.set(key(b),{bytes:value.bytes,state:JSON.parse(JSON.stringify(value.state))});},
    importMarkers:async()=> 'Imported',jump:async()=>{},open:async()=>null};
  const w=new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window;
  w.setInterval=fn=>{tick=fn;return 1};w.MNZip=zip;w.MarkerNoteReview=core;w.MNHost=host;w.confirm=()=>true;
  attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8')); const wait=()=>new Promise(r=>setTimeout(r,8)); await wait();
  const d=w.document, bytes=packageZip(manifest([marker('one',10,10),marker('two',20,20)]));
  await w.MNLoadReview(bytes); d.getElementById('import').click(); await wait();
  d.querySelector('.marker [data-action=done]').click(); await wait(); assert.ok(d.querySelector('.marker.done'));
  active={project:'projectB',sequence:'seqB'}; await tick(); await wait();
  assert.equal(d.getElementById('reviewWorkspace').hidden,true);
  await w.MNLoadReview(bytes); d.getElementById('import').click(); await wait();
  assert.equal(d.querySelectorAll('.marker.done').length,0);
  d.querySelectorAll('.marker [data-action=done]')[1].click();await wait();
  active={project:'projectA',sequence:'seqA'}; await tick(); await wait();
  assert.equal(d.querySelectorAll('.marker.done').length,1); assert.match(d.querySelector('.marker.done').textContent,/one/);
  active={project:'projectB',sequence:'seqB'}; await tick(); await wait(); assert.match(d.querySelector('.marker.done').textContent,/two/);
  w.close();
});

test('CEP cache keeps separate reviews per project and sequence, and migrates matching legacy cache', async () => {
  const { IDBFactory } = require('fake-indexeddb');
  const indexedDB = new IDBFactory(), w = {};
  vm.runInNewContext(fs.readFileSync('premiere/cep/host.js','utf8'),{window:w,indexedDB,Promise,document:{},console});
  const a={project:'a',sequence:'x'}, b={project:'b',sequence:'x'}, c={project:'a',sequence:'y'};
  await w.MNHost.saveCache({bytes:new Uint8Array([1]).buffer,state:{binding:a,done:{one:true}}});
  await w.MNHost.saveCache({bytes:new Uint8Array([2]).buffer,state:{binding:b,done:{two:true}}});
  assert.equal((await w.MNHost.loadCache(a)).state.done.one,true);
  assert.equal((await w.MNHost.loadCache(b)).state.done.two,true);
  assert.equal(await w.MNHost.loadCache(c),null);
  await new Promise((resolve,reject)=>{const r=indexedDB.open('MarkerNoteReviewCache',1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('state','readwrite');tx.objectStore('state').put({bytes:new Uint8Array([3]).buffer,state:{binding:c,done:{three:true}}},'last');tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error);};r.onerror=()=>reject(r.error);});
  assert.equal((await w.MNHost.loadCache(c)).state.done.three,true);
});

test('UXP cache keeps review data separate by project and sequence', async () => {
  const files=new Map();
  const folder={createFile:async name=>({write:async value=>{files.set(name,value)}}),getEntry:async name=>{if(!files.has(name)) throw Error('missing');return {read:async()=>files.get(name)};}};
  const uxp={storage:{localFileSystem:{getDataFolder:async()=>folder},formats:{binary:'binary'}}};
  const w={}; vm.runInNewContext(fs.readFileSync('premiere/uxp/host.js','utf8'),{window:w,require:n=>n==='uxp'?uxp:n==='premierepro'?{}:n==='./review-core.js'?core:zip,console});
  const a={project:'a',sequence:'x'}, b={project:'b',sequence:'x'};
  await w.MNHost.saveCache({bytes:new Uint8Array([1]).buffer,state:{binding:a,done:{one:true}}});
  await w.MNHost.saveCache({bytes:new Uint8Array([2]).buffer,state:{binding:b,done:{two:true}}});
  assert.equal((await w.MNHost.loadCache(a)).state.done.one,true);assert.equal((await w.MNHost.loadCache(b)).state.done.two,true);
  assert.equal(await w.MNHost.loadCache({project:'a',sequence:'unknown'}),null);
});

test('clicking a review marker jumps, shows its image, and action icons show help without jumping', async () => {
  const {JSDOM}=require('jsdom'), w=new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window;
  let jumps=[];w.MNZip=zip;w.MarkerNoteReview=core;w.confirm=()=>true;
  w.MNHost={context:async()=>({project:'p',sequence:'s'}),importMarkers:async()=> 'ok',open:async()=>null,jump:async m=>{jumps.push(m.id)}};
  attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));await w.MNLoadReview(packageZip(manifest([marker('one',10,10,'images/marker-1.png')]),{'images/marker-1.png':png}));
  const d=w.document;d.getElementById('import').click();await new Promise(r=>setTimeout(r,0));
  d.querySelector('.marker-main').click();assert.equal(d.getElementById('image').hidden,false);await new Promise(r=>setTimeout(r,0));assert.deepEqual(jumps,['one']);
  for (const [action,label] of [['edit','Edit note'],['done','Mark done'],['delete','Delete marker'],['jump','Jump to marker']]) {
    const button=d.querySelector('[data-action='+action+']'); button.dispatchEvent(new w.MouseEvent('mouseenter'));
    assert.equal(d.getElementById('iconTooltip').textContent,label);assert.equal(d.getElementById('iconTooltip').hidden,false);
    button.dispatchEvent(new w.MouseEvent('mouseleave'));assert.equal(d.getElementById('iconTooltip').hidden,true); button.focus(); assert.equal(d.getElementById('iconTooltip').hidden,false); button.blur(); assert.equal(d.getElementById('iconTooltip').hidden,true);
  }
  d.querySelector('[data-action=done]').click();await new Promise(r=>setTimeout(r,0));assert.deepEqual(jumps,['one']);w.close();
});

test('rapid marker selection jumps to the latest selection and disabled actions remain safe', async () => {
  const {JSDOM}=require('jsdom'), w=new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window;
  let jumps=[], release; w.MNZip=zip; w.MarkerNoteReview=core;
  w.MNHost={context:async()=>({project:'p',sequence:'s'}), importMarkers:async()=> 'ok', jump:async m=>{jumps.push(m.id); if(m.id==='one') await new Promise(r=>release=r);}};
  attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8')); await w.MNLoadReview(packageZip(manifest([marker('one',1,1),marker('two',2,2),marker('three',3,3)])));
  const d=w.document; let disabled=d.querySelector('[data-action=delete]'); assert.equal(disabled.getAttribute('aria-disabled'),'true'); disabled.dispatchEvent(new w.MouseEvent('mouseenter')); assert.match(d.getElementById('iconTooltip').textContent,/import first/); disabled.click(); assert.match(d.getElementById('status').textContent,/Import this review/);
  d.getElementById('import').click(); await new Promise(r=>setTimeout(r,0)); d.querySelectorAll('.marker-main')[0].click(); await new Promise(r=>setTimeout(r,0));
  d.querySelectorAll('.marker-main')[1].click(); d.querySelectorAll('.marker-main')[2].click(); release(); await new Promise(r=>setTimeout(r,0)); assert.deepEqual(jumps,['one','three']); assert.equal(d.querySelector('.marker.selected .marker-name').textContent,'three'); w.close();
});

test('review panel applies automatic text direction to user content and editor fields', async () => {
  const {JSDOM}=require('jsdom'), w=new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window;
  w.MNZip=zip; w.MarkerNoteReview=core; w.MNHost={context:async()=>({project:'p',sequence:'s'}), importMarkers:async()=> 'ok', jump:async()=>{}};
  attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));
  const m=marker('ar',1,1);m.name='عنوان';m.comment='ملاحظة English 123';await w.MNLoadReview(packageZip(manifest([m])));
  const d=w.document; for(const id of ['search','formName','formComment','title','note'])assert.equal(d.getElementById(id).dir,'auto');
  assert.equal(d.querySelector('.marker-name').dir,'auto');assert.equal(d.querySelector('.marker-comment').dir,'auto');d.querySelector('.marker-main').click();
  assert.equal(d.getElementById('note').textContent,'ملاحظة English 123'); w.close();
});

test('macOS CEP installer confirms, installs, backs up, and reports settings failures', {skip: process.platform === 'win32'}, () => {
  const path=require('node:path'), os=require('node:os'), child=require('node:child_process');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'markernote installer ')), bin=path.join(dir,'bin'), home=path.join(dir,'home with spaces'), log=path.join(dir,'defaults.log');
  try {
    fs.mkdirSync(bin,{recursive:true});fs.mkdirSync(home,{recursive:true});
    fs.writeFileSync(path.join(bin,'uname'),'#!/bin/sh\necho Darwin\n',{mode:0o755});
    fs.writeFileSync(path.join(bin,'defaults'),'#!/bin/sh\nprintf "%s\\n" "$*" >> "$TEST_DEFAULTS_LOG"\nif [ "${FAIL_12:-}" = yes ] && [ "$2" = com.adobe.CSXS.12 ]; then exit 1; fi\n',{mode:0o755});
    const env={...process.env, HOME:home, PATH:bin+path.delimiter+process.env.PATH,TEST_DEFAULTS_LOG:log};
    const run=(input,extra={})=>child.spawnSync('/bin/bash',[path.resolve('premiere/Install-CEP-mac.command')],{input,encoding:'utf8',env:{...env,...extra}});
    const parent=path.join(home,'Library/Application Support/Adobe/CEP/extensions'), dest=path.join(parent,'MarkerNoteReview');
    let result=run('no\n');assert.equal(result.status,0);assert.match(result.stdout,/Cancelled/);assert.equal(fs.existsSync(parent),false);
    result=run('YES\n');assert.equal(result.status,0,result.stdout+result.stderr);assert.ok(fs.existsSync(path.join(dest,'CSXS/manifest.xml')));
    assert.match(fs.readFileSync(log,'utf8'),/write com\.adobe\.CSXS\.11 PlayerDebugMode -string 1/);assert.match(fs.readFileSync(log,'utf8'),/write com\.adobe\.CSXS\.12 PlayerDebugMode -string 1/);
    fs.writeFileSync(path.join(dest,'old-file'),'preserve me'); result=run('YES\n'); assert.equal(result.status,0,result.stdout+result.stderr);
    const root=path.join(home,'Library/Application Support/Adobe/MarkerNote-backups');const backups=fs.readdirSync(root);assert.equal(backups.length,1);
    assert.equal(fs.readFileSync(path.join(root,backups[0],'MarkerNoteReview/old-file'),'utf8'),'preserve me');assert.equal(fs.existsSync(path.join(dest,'old-file')),false);
    result=run('YES\n',{FAIL_12:'yes'});assert.equal(result.status,1);assert.match(result.stdout,/CSXS 12 failed/);assert.ok(fs.existsSync(path.join(dest,'CSXS/manifest.xml')));
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});

test('opening a ZIP imports automatically, retries partial failures, and cache restore never imports', async () => {
  const { JSDOM } = require('jsdom'); let saved = null, imports = 0, calls = [];
  const bytes = packageZip(manifest([marker('a',25,25),marker('b',50,50)]));
  const host = {
    context: async () => ({project:'p',sequence:'s'}), open: async () => bytes,
    saveCache: async data => { saved = {bytes:data.bytes, state:JSON.parse(JSON.stringify(data.state))}; }, loadCache: async () => saved,
    importMarkers: async (m, status, expected) => { imports++; calls.push({ ids:m.markers.map(x=>x.id), binding:{...expected} }); if (imports === 1) throw Error('sequence changed after first marker'); return 'Imported 1, already linked 1.'; },
    jump: async () => {}
  };
  async function make() { const w = new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window; w.MNZip=zip; w.MarkerNoteReview=core; w.MNHost=host; attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8')); await new Promise(r=>setTimeout(r,10)); return w; }
  let w=await make(), d=w.document;
  d.getElementById('openEmpty').click(); await new Promise(r=>setTimeout(r,10));
  assert.equal(imports,1); assert.deepEqual(calls[0].binding,{project:'p',sequence:'s'}); assert.equal(calls[0].ids.length,2); assert.ok(calls[0].ids.every(id=>/^review-[a-f0-9]{64}$/.test(id))); assert.notEqual(calls[0].ids[0],calls[0].ids[1]);
  assert.match(d.getElementById('status').textContent,/Review loaded, but import stopped.*already have been created/);
  d.getElementById('import').click(); await new Promise(r=>setTimeout(r,10)); assert.equal(imports,2);
  assert.match(d.getElementById('status').textContent,/Imported 1, already linked 1.*Save/); w.close();
  w=await make(); assert.equal(imports,2); assert.equal(w.document.querySelectorAll('.marker').length,2); assert.match(w.document.getElementById('status').textContent,/restored/); w.close();
});

test('canceled and invalid opens do not import; no sequence leaves a loaded review for retry', async () => {
  const { JSDOM } = require('jsdom'); let next = null, binding = null, imports = 0;
  const w = new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window, d=w.document;
  w.MNZip=zip; w.MarkerNoteReview=core;
  w.MNHost={open:async()=>next,context:async()=>binding,importMarkers:async()=>{imports++;return 'Imported 1.';}};
  attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));
  async function click() { d.getElementById('openEmpty').click(); await new Promise(r=>setTimeout(r,5)); }
  await click(); assert.equal(imports,0); assert.equal(d.getElementById('emptyState').hidden,false);
  next=Uint8Array.from([1,2,3]); await click(); assert.equal(imports,0); assert.match(d.getElementById('status').textContent,/Could not open package/);
  next=packageZip(manifest([marker('a',25,25)])); await click(); assert.equal(imports,0); assert.equal(d.getElementById('reviewWorkspace').hidden,false); assert.match(d.getElementById('status').textContent,/Review loaded, but markers were not imported/);
  binding={project:'p',sequence:'s'}; d.getElementById('import').click(); await new Promise(r=>setTimeout(r,5)); assert.equal(imports,1); w.close();
});

test('sequence change during ZIP opening prevents automatic writes and concurrent opens', async () => {
  const { JSDOM } = require('jsdom'); let resolveOpen, opens=0, contexts=0, imports=0;
  const w = new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window, d=w.document;
  w.MNZip=zip; w.MarkerNoteReview=core;
  w.MNHost={open:()=>{opens++;return new Promise(r=>resolveOpen=r)},context:async()=>({project:'p',sequence:++contexts===1?'s1':'s2'}),importMarkers:async()=>{imports++;return 'ok';}};
  attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8')); d.getElementById('openEmpty').click(); d.getElementById('openEmpty').click(); assert.equal(opens,1);
  resolveOpen(packageZip(manifest([marker('a',25,25)]))); await new Promise(r=>setTimeout(r,5));
  assert.equal(imports,0); assert.match(d.getElementById('status').textContent,/sequence changed/); assert.equal(d.getElementById('reviewWorkspace').hidden,false); w.close();
});

test('CEP adapter pins project and sequence for every marker and stops after a context change', async () => {
  const calls=[]; let project='p'; let writes=0;
  const w={fflate:zip, __adobe_cep__:{evalScript(call,cb) {
    calls.push(call);
    if (call.startsWith('MN_info(')) return cb('OK|s|0|10160640000|p');
    if (call.startsWith('MN_add(')) { writes++; const args=JSON.parse('['+call.slice(7,-1)+']'); assert.equal(args[4],'p'); if (project !== args[4]) return cb('ERROR|Active project or sequence changed.'); project='other'; return cb('OK'); }
    cb('ERROR|unexpected');
  }}};
  vm.runInNewContext(fs.readFileSync('premiere/cep/host.js','utf8'),{window:w,document:{},Promise,Number,JSON});
  const m=manifest([marker('a',25,25),marker('b',50,50)]);
  await assert.rejects(w.MNHost.importMarkers(m,()=>{},{project:'wrong',sequence:'s'}),/changed/); assert.equal(writes,0);
  await assert.rejects(w.MNHost.importMarkers(m,()=>{},{project:'p',sequence:'s'}),/changed/); assert.equal(writes,2);
});

test('UXP adapter detects sequence changes immediately before writing', async () => {
  let current='s', writes=0;
  const seq={guid:'s',getZeroPoint:async()=>({seconds:0}),getTimebase:async()=>String(254016000000/25)};
  const project={guid:'p',getActiveSequence:async()=>current==='s'?seq:{guid:'other'},lockedAccess:fn=>fn(),executeTransaction:()=>{writes++;return true;}};
  const group={getMarkers:async()=>{current='other';return []}};
  const ppro={Project:{getActiveProject:async()=>project},Markers:{getMarkers:async()=>group},TickTime:{createWithSeconds:seconds=>({seconds})}};
  const window={}; vm.runInNewContext(fs.readFileSync('premiere/uxp/host.js','utf8'),{window,require:name=>name==='premierepro'?ppro:name==='uxp'?{}:name==='./review-core.js'?core:zip,console});
  await assert.rejects(window.MNHost.importMarkers(manifest([marker('a',25,25)]),()=>{},{project:'p',sequence:'s'}),/changed/); assert.equal(writes,0);
});

test('multiple reviewer ZIPs merge safely, retain images and collisions, and restore without importing', async () => {
  const {JSDOM}=require('jsdom'); let saved=null, next, imports=0, deleted=[], jumps=[]; const native=[];
  const host={context:async()=>({project:'p',sequence:'s'}),open:async()=>next,
    saveCache:async v=>{saved={bytes:v.bytes,state:JSON.parse(JSON.stringify(v.state))}},loadCache:async()=>saved,
    importMarkers:async(m,status,binding,report)=>{imports++; let linked=0, collision=0;
      for(const item of m.markers){if(native.some(x=>x.id===item.id)){report(item,'linked');linked++;continue;}
        if(native.some(x=>x.startFrame===item.startFrame)){report(item,'collision');collision++;continue;}
        native.push({...item});report(item,'linked');linked++;} return `Linked ${linked}, collisions ${collision}.`;},
    deleteMarker:async (binding,m)=>{deleted.push(m.id)}, jump:async m=>{jumps.push(m.id)}};
  async function make(){ const w=new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window; w.MNZip=zip;w.MarkerNoteReview=core;w.MNHost=host;w.confirm=()=>true;attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8')); await new Promise(r=>setTimeout(r,10));return w; }
  let w=await make(),d=w.document;
  for(let i=0;i<5;i++){
    const m=marker('same-id',i===1?25:(i+1)*25,i===1?25:(i+1)*25,'images/marker-1.png');m.name='Note '+(i+1);m.comment='Reviewer '+(i+1);
    const image=Uint8Array.from([...png,i]); next={bytes:packageZip(manifest([m]),{'images/marker-1.png':image}),name:'Reviewer '+(i+1)+'.zip'};
    d.getElementById(i===0?'openEmpty':'open').click();if(i) await chooseReview(d);else await new Promise(r=>setTimeout(r,12));
  }
  assert.equal(imports,5);assert.equal(d.querySelectorAll('.marker').length,5);assert.equal(native.length,4);
  assert.equal(new Set(core.parse(new Uint8Array(saved.bytes),zip).manifest.markers.map(x=>x.id)).size,5);
  const rows=Array.from(d.querySelectorAll('.marker')), conflict=rows.find(r=>r.textContent.includes('Note 2'));
  assert.match(conflict.textContent,/Reviewer 2.zip/); assert.match(conflict.textContent,/Not imported · time occupied/);
  assert.equal(conflict.querySelector('[data-action=edit]').getAttribute('aria-disabled'),'true');assert.equal(conflict.querySelector('[data-action=delete]').getAttribute('aria-disabled'),'true');
  conflict.querySelector('.marker-main').click();await new Promise(r=>setTimeout(r,0));assert.deepEqual(jumps,[]);assert.equal(d.getElementById('image').src,'data:image/png;base64,'+Buffer.from([...png,1]).toString('base64'));
  conflict.querySelector('[data-action=delete]').click();await new Promise(r=>setTimeout(r,0));assert.deepEqual(deleted,[]);
  rows.find(r=>r.textContent.includes('Note 1')).querySelector('[data-action=done]').click();await new Promise(r=>setTimeout(r,10));w.close();
  w=await make();d=w.document;assert.equal(imports,5);assert.equal(d.querySelectorAll('.marker').length,5);assert.equal(d.querySelectorAll('.marker.done').length,1);assert.match(d.getElementById('list').textContent,/Not imported · time occupied/);
  const restored=Array.from(d.querySelectorAll('.marker')).find(r=>r.textContent.includes('Note 2'));restored.querySelector('.marker-main').click();assert.equal(d.getElementById('image').src,'data:image/png;base64,'+Buffer.from([...png,1]).toString('base64'));w.close();
});

test('adding review rejects mismatched fps, wrong sequence and duplicates without changing the current review', async () => {
  const {JSDOM}=require('jsdom');let next, binding={project:'p',sequence:'s'}, imports=0;
  const w=new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window,d=w.document;
  w.MNZip=zip;w.MarkerNoteReview=core;w.confirm=()=>false;w.MNHost={context:async()=>({...binding}),open:async()=>next,importMarkers:async()=>{imports++;return 'ok'}};
  attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));const original=packageZip(manifest([marker('a',25,25)]));next={bytes:original,name:'one.zip'};d.getElementById('openEmpty').click();await new Promise(r=>setTimeout(r,5));
  next={bytes:original,name:'copy.zip'};d.getElementById('open').click();await chooseReview(d);assert.equal(imports,1);assert.equal(d.querySelectorAll('.marker').length,1);
  const wrong=manifest([marker('b',50,50)]);wrong.fps=24;wrong.fpsKey='24';next={bytes:packageZip(wrong),name:'wrong.zip'};d.getElementById('open').click();await chooseReview(d);assert.match(d.getElementById('status').textContent,/frame rates/);assert.equal(imports,1);assert.equal(d.querySelectorAll('.marker').length,1);
  binding.sequence='other';next={bytes:packageZip(manifest([marker('c',75,75)])),name:'other.zip'};d.getElementById('open').click();await chooseReview(d);assert.match(d.getElementById('status').textContent,/sequence changed/);assert.equal(imports,1);assert.equal(d.querySelectorAll('.marker').length,1);w.close();
});

test('clear cache requires confirmation, waits for saves, resets only panel data and reports failures', async () => {
  const {JSDOM}=require('jsdom');let saved=null,release,clears=0,allow=false,fail=false;
  const w=new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window,d=w.document;
  w.MNZip=zip;w.MarkerNoteReview=core;w.confirm=()=>allow;
  w.MNHost={context:async()=>({project:'p',sequence:'s'}),loadCache:async()=>null,open:async()=>packageZip(manifest([marker('a',1,1)])),
    saveCache:async data=>{if(!release) await new Promise(r=>release=r);saved=data},clearCache:async()=>{clears++;if(fail)throw Error('no access');saved=null},importMarkers:async()=> 'ok'};
  attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));await new Promise(r=>setTimeout(r,5));await w.MNLoadReview(packageZip(manifest([marker('a',1,1)])));await new Promise(r=>setTimeout(r,5));
  d.getElementById('clearCache').click();await new Promise(r=>setTimeout(r,0));assert.equal(clears,0);assert.equal(d.getElementById('reviewWorkspace').hidden,false);
  allow=true;d.getElementById('clearCache').click();await new Promise(r=>setTimeout(r,0));assert.equal(clears,0);release();await new Promise(r=>setTimeout(r,10));assert.equal(clears,1);assert.equal(saved,null);assert.equal(d.getElementById('emptyState').hidden,false);assert.match(d.getElementById('status').textContent,/Premiere markers and original ZIPs were not deleted/);
  fail=true;d.getElementById('clearCache').click();await new Promise(r=>setTimeout(r,5));assert.match(d.getElementById('status').textContent,/Could not clear.*no access/);w.close();
});

test('CEP clear cache removes only MarkerNote review records, including legacy entries', async () => {
  const {IDBFactory}=require('fake-indexeddb'), indexedDB=new IDBFactory(), w={};
  vm.runInNewContext(fs.readFileSync('premiere/cep/host.js','utf8'),{window:w,indexedDB,Promise,document:{},console});
  const a={project:'p',sequence:'a'}, b={project:'p',sequence:'b'};
  await w.MNHost.saveCache({bytes:new Uint8Array([1]).buffer,state:{binding:a}}); await w.MNHost.saveCache({bytes:new Uint8Array([2]).buffer,state:{binding:b}});
  await new Promise((resolve,reject)=>{const r=indexedDB.open('OtherExtension',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>{const db=r.result,tx=db.transaction('data','readwrite');tx.objectStore('data').put('keep','key');tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error)};r.onerror=()=>reject(r.error)});
  await w.MNHost.clearCache();assert.equal(await w.MNHost.loadCache(a),null);assert.equal(await w.MNHost.loadCache(b),null);
  const other=await new Promise((resolve,reject)=>{const r=indexedDB.open('OtherExtension',1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('data','readonly'),get=tx.objectStore('data').get('key');tx.oncomplete=()=>{db.close();resolve(get.result)};tx.onerror=()=>reject(tx.error)};r.onerror=()=>reject(r.error)});assert.equal(other,'keep');
});

test('UXP cache clearing removes only review cache files', async () => {
  const files=new Map([['review-p-a.zip','x'],['review-p-a.json','x'],['review.zip','x'],['review-state.json','x'],['other.json','keep']]);
  const folder={getEntries:async()=>Array.from(files.keys(),name=>({name,isFile:true,delete:async()=>files.delete(name)}))};
  const uxp={storage:{localFileSystem:{getDataFolder:async()=>folder}}},w={};
  vm.runInNewContext(fs.readFileSync('premiere/uxp/host.js','utf8'),{window:w,require:n=>n==='uxp'?uxp:n==='premierepro'?{}:n==='./review-core.js'?core:zip,console});
  await w.MNHost.clearCache();assert.deepEqual([...files.keys()],['other.json']);
});

test('CEP import reports which individual markers are linked or collide', async () => {
  const w={fflate:zip,__adobe_cep__:{evalScript(call,cb){if(call.startsWith('MN_info('))cb('OK|s|0|10160640000|p');else if(call.startsWith('MN_add(')){const args=JSON.parse('['+call.slice(7,-1)+']');cb(args[1].id==='b'?'COLLISION':'OK')}else cb('ERROR|unexpected')}}};
  vm.runInNewContext(fs.readFileSync('premiere/cep/host.js','utf8'),{window:w,document:{},Promise,Number,JSON});
  const results=[];assert.match(await w.MNHost.importMarkers(manifest([marker('a',1,1),marker('b',2,2)]),()=>{},{project:'p',sequence:'s'},(item,result)=>results.push([item.id,result])),/collisions 1/);
  assert.deepEqual(results,[['a','linked'],['b','collision']]);
});

test('partial merge failure keeps progress and marks unimported notes as pending for retry', async () => {
  const {JSDOM}=require('jsdom');let next, saved, imports=0;
  const w=new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window,d=w.document;
  w.MNZip=zip;w.MarkerNoteReview=core;w.confirm=()=>true;
  w.MNHost={context:async()=>({project:'p',sequence:'s'}),open:async()=>next,saveCache:async v=>{saved={bytes:v.bytes,state:JSON.parse(JSON.stringify(v.state))}},
    importMarkers:async(m,status,binding,report)=>{imports++;report(m.markers[0],'linked');if(imports===2)throw Error('Premiere stopped');for(const x of m.markers.slice(1))report(x,'linked');return 'Imported';}};
  attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));next={name:'one.zip',bytes:packageZip(manifest([marker('a',25,25)]))};d.getElementById('openEmpty').click();await new Promise(r=>setTimeout(r,10));
  next={name:'two.zip',bytes:packageZip(manifest([marker('b',50,50)]))};d.getElementById('open').click();await chooseReview(d);
  const row=Array.from(d.querySelectorAll('.marker')).find(r=>r.textContent.includes('two.zip'));assert.match(row.textContent,/Not imported yet/);assert.equal(row.querySelector('[data-action=edit]').getAttribute('aria-disabled'),'true');assert.match(d.getElementById('status').textContent,/Premiere stopped/);const markerId=core.parse(new Uint8Array(saved.bytes),zip).manifest.markers.find(x=>x.name==='b').id;assert.equal(saved.state.linked[markerId],'pending');
  d.getElementById('import').click();await new Promise(r=>setTimeout(r,10));assert.equal(d.querySelectorAll('.marker-unlinked').length,0);assert.equal(saved.state.linked[markerId],'linked');w.close();
});

test('review marker IDs that match object properties remain visible and tracked', async () => {
  const {JSDOM}=require('jsdom');const w=new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window,d=w.document;
  w.MNZip=zip;w.MarkerNoteReview=core;w.confirm=()=>true;w.MNHost={context:async()=>({project:'p',sequence:'s'}),open:async()=>({name:'one.zip',bytes:packageZip(manifest([marker('__proto__',1,1)]))}),importMarkers:async(m,s,b,report)=>{report(m.markers[0],'linked');return 'ok'}};
  attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));d.getElementById('openEmpty').click();await new Promise(r=>setTimeout(r,10));
  assert.equal(d.querySelectorAll('.marker').length,1);assert.match(d.getElementById('list').textContent,/one.zip/);d.querySelector('[data-action=done]').click();await new Promise(r=>setTimeout(r,0));assert.ok(d.querySelector('.marker.done'));w.close();
});

test('cleared merged reviews reopen in either order and reconnect only to their own marker IDs', async () => {
  const {JSDOM}=require('jsdom'); let saved=null,next,creates=0; const native=[];
  const host={context:async()=>({project:'p',sequence:'s'}),open:async()=>next,loadCache:async()=>saved,saveCache:async v=>{saved={bytes:v.bytes,state:JSON.parse(JSON.stringify(v.state))}},clearCache:async()=>{saved=null},
    importMarkers:async(m,status,binding,report)=>{for(const x of m.markers){if(native.some(y=>y.id===x.id)){report(x,'linked');continue}if(native.some(y=>y.startFrame===x.startFrame)){report(x,'collision');continue}native.push({...x});creates++;report(x,'linked')}return 'ok'}};
  const a=marker('same',25,25),b=marker('same',50,50);a.name='A';b.name='B';const zipA=packageZip(manifest([a])),zipB=packageZip(manifest([b]));
  const w=new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window,d=w.document;w.MNZip=zip;w.MarkerNoteReview=core;w.MNHost=host;w.confirm=()=>true;
  attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));await new Promise(r=>setTimeout(r,8));
  async function open(bytes,name,first=false){next={bytes,name};d.getElementById(first?'openEmpty':'open').click();if(first) await new Promise(r=>setTimeout(r,12));else await chooseReview(d);}
  await open(zipA,'a.zip',true);await open(zipB,'b.zip');assert.equal(creates,2); const original=native.map(x=>({name:x.name,id:x.id}));assert.notEqual(original[0].id,original[1].id);
  d.getElementById('clearCache').click();await new Promise(r=>setTimeout(r,10));assert.equal(saved,null);
  await open(zipB,'b.zip',true);await open(zipA,'a.zip');assert.equal(creates,2);assert.equal(d.querySelectorAll('.marker-unlinked').length,0);
  const restored=core.parse(new Uint8Array(saved.bytes),zip).manifest.markers;for(const x of original)assert.equal(restored.find(m=>m.name===x.name).id,x.id);
  await open(zipA,'renamed.zip');assert.equal(d.querySelectorAll('.marker').length,2);assert.match(d.getElementById('status').textContent,/already loaded/);w.close();
});

test('failed review cache save prevents importing until retry can persist marker identities', async () => {
  const {JSDOM}=require('jsdom');let fail=true,imports=0;
  const w=new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window,d=w.document;
  w.MNZip=zip;w.MarkerNoteReview=core;w.MNHost={context:async()=>({project:'p',sequence:'s'}),open:async()=>packageZip(manifest([marker('a',1,1)])),saveCache:async()=>{if(fail)throw Error('disk full')},importMarkers:async()=>{imports++;return 'ok'}};
  attachReports(w.MNHost);w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));d.getElementById('openEmpty').click();await new Promise(r=>setTimeout(r,15));assert.equal(imports,0);assert.match(d.getElementById('status').textContent,/review cache/);assert.equal(d.getElementById('reviewWorkspace').hidden,false);
  fail=false;d.getElementById('import').click();await new Promise(r=>setTimeout(r,10));assert.equal(imports,1);w.close();
});

test('SHA-256 identity library works in the CEP browser and all panel copies match', () => {
  const window={},ctx={window,ArrayBuffer,Uint8Array,console};vm.runInNewContext(fs.readFileSync('premiere/cep/sha256.js','utf8'),ctx);
  assert.equal(window.sha256('abc'),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  for(const h of ['cep','uxp'])for(const name of ['sha256.js','sha256-LICENSE.txt','review-core.js','panel.js','panel.css'])assert.equal(fs.readFileSync(`premiere/${h}/${name}`,'utf8'),fs.readFileSync(`premiere/common/${name}`,'utf8'));
  assert.match(fs.readFileSync('premiere/cep/index.html','utf8'),/sha256\.js/);assert.doesNotMatch(fs.readFileSync('premiere/uxp/index.html','utf8'),/sha256\.js/);
});

test('missing per-marker host results never enable destructive actions', async () => {
  const {JSDOM}=require('jsdom'),w=new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window,d=w.document;
  w.MNZip=zip;w.MarkerNoteReview=core;w.MNHost={open:async()=>packageZip(manifest([marker('one',1,1)])),context:async()=>({project:'p',sequence:'s'}),importMarkers:async (m,s,b,report)=>'Imported without details'};
  w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));d.getElementById('openEmpty').click();await new Promise(r=>setTimeout(r,10));
  assert.match(d.getElementById('status').textContent,/did not confirm every marker/);assert.equal(d.querySelector('[data-action=delete]').getAttribute('aria-disabled'),'true');assert.match(d.getElementById('list').textContent,/Not imported yet/);w.close();
});

function overwriteFixture() {
  const {JSDOM}=require('jsdom');let next, current={project:'p',sequence:'s'},saved=null,imports=0, failAfter=Infinity, deleted=0, ambiguous=false, preflightError='', confirm=true, captured=[];
  const items=[{id:'user-marker',startFrame:500,name:'Unrelated'}];
  const host={
    context:async()=>({...current}),open:async()=>next,loadCache:async()=>saved,
    saveCache:async v=>{saved={bytes:v.bytes,state:JSON.parse(JSON.stringify(v.state))}},
    preflightImport:async(m,b)=>{if(b.project!==current.project || b.sequence!==current.sequence)throw Error('sequence changed');if(preflightError)throw Error(preflightError)},
    inspectMarkers:async(b,ids)=>{if(b.project!==current.project||b.sequence!==current.sequence)throw Error('sequence changed');return ids.map(id=>ambiguous?2:items.filter(x=>x.id===id).length)},
    importMarkers:async(m,status,b,report)=>{imports++;if(b.project!==current.project||b.sequence!==current.sequence)throw Error('sequence changed');for(const x of m.markers){if(items.some(y=>y.id===x.id)){report(x,'linked');continue}if(items.some(y=>y.startFrame===x.startFrame)){report(x,'collision');continue}items.push({...x});report(x,'linked')}return 'Import complete.';},
    deleteMarker:async(b,m)=>{if(b.project!==current.project||b.sequence!==current.sequence)throw Error('sequence changed');if(deleted>=failAfter)throw Error('simulated failure');const matches=items.filter(x=>x.id===m.id);if(matches.length!==1)throw Error('ambiguous');items.splice(items.indexOf(matches[0]),1);deleted++},
    addAtPlayhead:async(b,m)=>{items.push({...m,startFrame:300});return 300},jump:async()=>{}
  };
  const w=new JSDOM(fs.readFileSync('premiere/common/index.html','utf8'),{runScripts:'outside-only'}).window,d=w.document;
  w.MNZip=zip;w.MarkerNoteReview=core;w.MNHost=host;w.confirm=message=>{captured.push(message);return confirm};w.eval(fs.readFileSync('premiere/common/panel.js','utf8'));
  return {w,d,host,items,get saved(){return saved},get imports(){return imports},get deleted(){return deleted},get captured(){return captured},setNext(value){next=value},setBinding(value){current=value},setFailure(n){failAfter=n},setAmbiguous(v){ambiguous=v},setPreflight(v){preflightError=v},setConfirm(v){confirm=v}};
}
function zipNamed(name,id,frame) {const m=marker(id,frame,frame);m.name=name;return {name:name+'.zip',bytes:packageZip(manifest([m]))};}
async function fixtureOpen(f,value,first=false,choice='choiceMerge'){f.setNext(value);f.d.getElementById(first?'openEmpty':'open').click();if(first)await new Promise(r=>setTimeout(r,12));else await chooseReview(f.d,choice);}

test('overwrite removes only loaded ZIP markers, preserves unrelated and panel-added markers, then imports new notes', async () => {
  const f=overwriteFixture(),{w,d,items}=f;await new Promise(r=>setTimeout(r,10));
  await fixtureOpen(f,zipNamed('Old one','same',25),true);await fixtureOpen(f,zipNamed('Old two','same',50));
  d.getElementById('addMarker').click();d.getElementById('formName').value='Panel note';d.getElementById('markerForm').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,10));
  const oldIds=items.filter(x=>x.name.startsWith('Old')).map(x=>x.id);assert.equal(oldIds.length,2);
  const replacement=manifest([marker('new1',75,75),marker('new2',500,500)]);replacement.markers[0].name='New note';replacement.markers[1].name='Conflict';
  await fixtureOpen(f,{name:'New.zip',bytes:packageZip(replacement)},false,'choiceOverwrite');
  assert.equal(f.deleted,2);assert.ok(oldIds.every(id=>!items.some(x=>x.id===id)));assert.ok(items.some(x=>x.name==='Unrelated'));assert.ok(items.some(x=>x.name==='Panel note'));
  assert.ok(items.some(x=>x.name==='New note'));assert.ok(!items.some(x=>x.name==='Conflict'));assert.equal(d.querySelectorAll('.marker').length,2);assert.match(d.getElementById('list').textContent,/Not imported · time occupied/);
  assert.match(f.captured.find(x=>x.startsWith('Overwrite the current review')),/2 linked Premiere marker/);assert.match(d.getElementById('status').textContent,/Save the Premiere project/);assert.equal(core.parse(new Uint8Array(f.saved.bytes),zip).manifest.markers.length,2);w.close();
});

test('overwrite cancel, invalid package, missing and ambiguous IDs, mismatch and preflight failures never delete', async () => {
  const f=overwriteFixture(),{w,d,items}=f;await new Promise(r=>setTimeout(r,8));await fixtureOpen(f,zipNamed('Old','old',25),true);
  const replacement=zipNamed('New','new',75);const original=items.find(x=>x.name==='Old').id;
  await fixtureOpen(f,replacement,false,'choiceCancel');assert.equal(f.deleted,0);assert.match(d.getElementById('list').textContent,/Old/);
  f.setConfirm(false);await fixtureOpen(f,replacement,false,'choiceOverwrite');assert.equal(f.deleted,0);assert.equal(f.imports,1);f.setConfirm(true);
  await fixtureOpen(f,{name:'bad.zip',bytes:Uint8Array.from([1,2,3])},false,'choiceOverwrite');assert.equal(f.deleted,0);assert.match(d.getElementById('status').textContent,/ZIP/);
  f.setPreflight('Sequence frame rate does not match');await fixtureOpen(f,replacement,false,'choiceOverwrite');assert.equal(f.deleted,0);assert.match(d.getElementById('status').textContent,/frame rate/);f.setPreflight('');
  f.setAmbiguous(true);await fixtureOpen(f,replacement,false,'choiceOverwrite');assert.equal(f.deleted,0);assert.match(d.getElementById('status').textContent,/ambiguous/);f.setAmbiguous(false);
  const idx=items.findIndex(x=>x.id===original),removed=items.splice(idx,1)[0];await fixtureOpen(f,replacement,false,'choiceOverwrite');assert.equal(f.deleted,0);assert.match(d.getElementById('status').textContent,/could not be found/);items.push(removed);
  f.setBinding({project:'p',sequence:'other'});await fixtureOpen(f,replacement,false,'choiceOverwrite');assert.equal(f.deleted,0);assert.match(d.getElementById('status').textContent,/sequence changed/);assert.ok(items.some(x=>x.id===original));w.close();
});

test('overwrite stops safely after partial deletion and can retry without touching other markers', async () => {
  const f=overwriteFixture(),{w,d,items}=f;await new Promise(r=>setTimeout(r,8));
  const old=manifest([marker('a',25,25),marker('b',50,50)]);await fixtureOpen(f,{name:'old.zip',bytes:packageZip(old)},true);
  f.setFailure(1);const replacement=zipNamed('New','n',75);await fixtureOpen(f,replacement,false,'choiceOverwrite');assert.equal(f.deleted,1);assert.match(d.getElementById('status').textContent,/stopped after deleting 1/);assert.equal(f.imports,1);assert.equal(d.querySelectorAll('.marker').length,1);assert.equal(Object.values(f.saved.state.deleted).filter(Boolean).length,1);
  f.setFailure(Infinity);await fixtureOpen(f,replacement,false,'choiceOverwrite');assert.equal(f.deleted,2);assert.equal(f.imports,2);assert.match(d.getElementById('list').textContent,/New/);assert.ok(items.some(x=>x.name==='Unrelated'));w.close();
});

test('CEP preflight inspects exact tagged markers and refuses wrong project or duplicate IDs', () => {
  const items=[{comments:'[MarkerNote:one]'},{comments:'untagged'},{comments:'[MarkerNote:two]'}];
  const group={getFirstMarker:()=>items[0]||null,getNextMarker:m=>items[items.indexOf(m)+1]||null,deleteMarker:m=>items.splice(items.indexOf(m),1)};
  const ctx={app:{project:{documentID:'p',activeSequence:{sequenceID:'s',markers:group}}}};
  vm.runInNewContext(fs.readFileSync('premiere/cep/jsx/host.jsx','utf8'),ctx);
  assert.equal(ctx.MN_inspect('p','s',['one','two','missing']),'OK|1,1,0');assert.match(ctx.MN_inspect('wrong','s',['one']),/changed/);
  items.push({comments:'duplicate [MarkerNote:one]'});assert.equal(ctx.MN_inspect('p','s',['one']),'OK|2');assert.match(ctx.MN_delete('p','s','one'),/exactly one/);assert.equal(items.length,4);
});

test('CEP adapter preflights frame rate, sequence offset and tag counts before overwrite', async () => {
  let info='OK|s|0|10160640000|p';const w={fflate:zip,__adobe_cep__:{evalScript(call,cb){if(call.startsWith('MN_info('))cb(info);else if(call.startsWith('MN_inspect('))cb('OK|1,0');else cb('ERROR|unexpected')}}};
  vm.runInNewContext(fs.readFileSync('premiere/cep/host.js','utf8'),{window:w,document:{},Promise,Number,JSON});const binding={project:'p',sequence:'s'};
  await w.MNHost.preflightImport(manifest([marker('a',25,25)]),binding);assert.deepEqual(Array.from(await w.MNHost.inspectMarkers(binding,['a','b'])),[1,0]);
  const bad=manifest([marker('a',25,25)]);bad.fps=24;await assert.rejects(w.MNHost.preflightImport(bad,binding),/frame rate/);
  info='OK|other|0|10160640000|p';await assert.rejects(w.MNHost.preflightImport(manifest([marker('a',25,25)]),binding),/changed/);
  info='OK|s|25401600000000|10160640000|p';await assert.rejects(w.MNHost.preflightImport(manifest([marker('a',25,25)]),binding),/before the sequence start/);
});

test('UXP overwrite preflight checks active binding, frame rate and duplicate tags', async () => {
  const sequence={guid:'s',getTimebase:async()=>String(254016000000/25),getZeroPoint:async()=>({seconds:0})};
  let seq=sequence;const project={guid:'p',getActiveSequence:async()=>seq},markers=[{getComments:()=> '[MarkerNote:one]'},{getComments:()=> '[MarkerNote:one]'}];
  const ppro={Project:{getActiveProject:async()=>project},Markers:{getMarkers:async()=>({getMarkers:async()=>markers})}};
  const window={};vm.runInNewContext(fs.readFileSync('premiere/uxp/host.js','utf8'),{window,require:n=>n==='premierepro'?ppro:n==='uxp'?{}:n==='./review-core.js'?core:zip,console});
  const binding={project:'p',sequence:'s'};await window.MNHost.preflightImport(manifest([marker('a',1,1)]),binding);assert.deepEqual(Array.from(await window.MNHost.inspectMarkers(binding,['one','two'])),[2,0]);
  const bad=manifest([marker('a',1,1)]);bad.fps=24;await assert.rejects(window.MNHost.preflightImport(bad,binding),/frame rate/);
  seq={guid:'other'};await assert.rejects(window.MNHost.inspectMarkers(binding,['one']),/changed/);
});

test('sequence change between overwrite preflight and deletion stops without touching another sequence', async () => {
  const f=overwriteFixture(),{w,d,items,host}=f;await new Promise(r=>setTimeout(r,8));await fixtureOpen(f,zipNamed('Old','old',25),true);
  const original=host.inspectMarkers;host.inspectMarkers=async (binding,ids)=>{const counts=await original(binding,ids);f.setBinding({project:'p',sequence:'different'});return counts};
  await fixtureOpen(f,zipNamed('New','new',75),false,'choiceOverwrite');assert.equal(f.deleted,0);assert.ok(items.some(x=>x.name==='Old'));assert.equal(f.imports,1);assert.match(d.getElementById('status').textContent,/sequence changed/);w.close();
});

test('choice dialog cancels with Escape and leaves the existing review unchanged', async () => {
  const f=overwriteFixture(),{w,d}=f;await new Promise(r=>setTimeout(r,8));await fixtureOpen(f,zipNamed('Old','old',25),true);
  f.setNext(zipNamed('New','new',50));d.getElementById('open').click();await new Promise(r=>setTimeout(r,5));assert.equal(d.getElementById('reviewChoice').hidden,false);
  d.getElementById('choiceMerge').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,5));
  assert.equal(d.getElementById('reviewChoice').hidden,true);assert.equal(f.deleted,0);assert.equal(f.imports,1);assert.match(d.getElementById('list').textContent,/Old/);w.close();
});

test('UXP deletion rechecks the active sequence immediately before the transaction', async () => {
  let seqId='s', writes=0;
  const seq={guid:'s'},project={guid:'p',getActiveSequence:async()=>seqId==='s'?seq:{guid:'other'},lockedAccess:fn=>fn(),executeTransaction:()=>{writes++;return true}};
  const group={getMarkers:async()=>{seqId='other';return [{getComments:()=> '[MarkerNote:one]'}]}};
  const ppro={Project:{getActiveProject:async()=>project},Markers:{getMarkers:async()=>group}};
  const window={};vm.runInNewContext(fs.readFileSync('premiere/uxp/host.js','utf8'),{window,require:n=>n==='premierepro'?ppro:n==='uxp'?{}:n==='./review-core.js'?core:zip,console});
  await assert.rejects(window.MNHost.deleteMarker({project:'p',sequence:'s'},{id:'one'}),/changed/);assert.equal(writes,0);
});
