'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const yaml = require('js-yaml');

test('desktop builds verify macOS first, then build Windows and Linux', () => {
  const { jobs } = yaml.load(fs.readFileSync('.github/workflows/desktop-build.yml', 'utf8'));
  assert.equal(jobs['mac-build']['runs-on'], 'macos-latest');
  assert.equal(jobs['mac-build'].needs, 'prepare-draft');
  assert.ok(jobs['mac-build'].steps.some(step => step.run && step.run.includes('verify-mac-packages.sh')));
  assert.ok(jobs.build.needs.includes('mac-build'));
  assert.match(jobs['mac-build'].if, /\[no-mac\]/);
  assert.match(jobs.build.if, /needs\.mac-build\.result == 'skipped'/);
  assert.match(jobs['draft-release'].if, /needs\.build\.result == 'success'/);
  assert.match(jobs['draft-release'].steps[1].run, /No macOS build is included/);
  assert.deepEqual(jobs.build.strategy.matrix.include.map(item => item.os).sort(), ['ubuntu-latest', 'windows-latest']);
  assert.ok(jobs['draft-release'].needs.includes('mac-build'));
  assert.ok(jobs['cleanup-staging'].needs.includes('mac-build'));
});
