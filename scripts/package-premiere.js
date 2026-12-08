'use strict';
// Bundle source panels and documentation into an unsigned ZIP for development testing.
const fs = require('node:fs');
const path = require('node:path');
const { zipSync } = require('../vendor/fflate.js');
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'premiere');
const version = require('../package.json').version;
const output = process.argv[2] || path.join(root, 'dist', `MarkerNote-Premiere-extensions-${version}.zip`);
const files = {};
function add(relative) {
  const full = path.join(source, relative);
  if (fs.statSync(full).isDirectory()) {
    for (const name of fs.readdirSync(full).sort()) add(path.join(relative, name));
  } else {
    files['MarkerNote-Premiere/' + relative.split(path.sep).join('/')] = new Uint8Array(fs.readFileSync(full));
  }
}
for (const entry of ['README.md', 'cep', 'uxp', 'common']) add(entry);
fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
fs.writeFileSync(output, zipSync(files));
console.log(output);
