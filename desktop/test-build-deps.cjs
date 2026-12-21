'use strict';
// Regression for audited build-time dependency overrides. Use actual consumer
// resolution (not just the top-level lock) and electron-builder's own filter.
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const path = require('node:path');
const pkg = require('./package.json');
const lock = require('./package-lock.json');
assert.equal(lock.packages['node_modules/plist'].version, '5.0.1');
assert.equal(lock.packages['node_modules/minimatch'].version, '11.0.21');
assert.equal(lock.packages['node_modules/semver'].version, '7.8.6');
const consumers = ['app-builder-lib', '@electron/universal', '@electron/osx-sign'];
for (const name of consumers) {
  const local = createRequire(require.resolve(name));
  const plist = local('plist');
  const input = { CFBundleName: 'Video by Paker', CFBundleShortVersionString: pkg.version, Enabled: true, Number: 203 };
  assert.deepEqual(plist.parse(plist.build(input)), input, `${name}: plist XML contract`);
  const mm = local('minimatch');
  assert.equal(mm.minimatch('build/icon.png', '**/*.png'), true, `${name}: glob match`);
  assert.equal(mm.minimatch('desktop/main.js', '**/*.png'), false);
  assert.equal(new mm.Minimatch('build/icon.png', { dot: true }).match('build', true), true);
  const semver = local('semver');
  assert.equal(semver.satisfies('2.0.3', '^2.0.0'), true);
  assert.equal(semver.gt('2.0.3', '2.0.2'), true);
}
const { FileMatcher } = require('app-builder-lib/out/fileMatcher');
const matcher = new FileMatcher(__dirname, path.join(__dirname, 'dist'), x => x, pkg.build.files);
const filter = matcher.createFilter();
const stat = { isDirectory: () => false };
for (const file of pkg.build.files) {
  assert.equal(filter(path.join(__dirname, file), stat), true, `packager must include ${file}`);
}
for (const file of ['.env', 'test-build-deps.cjs', 'test-fixture.json', 'node_modules/plist/dist/index.js']) {
  assert.equal(filter(path.join(__dirname, file), stat), false, `packager must exclude ${file}`);
}
console.log('PASS: audited build dependencies resolve from actual consumers and preserve packaging filters');
