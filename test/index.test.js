import test from 'node:test';
import assert from 'node:assert/strict';
import { auditPackageSize, formatReport, walkFiles } from '../src/index.js';

test('walks files', () => {
  const files = walkFiles('examples/good');
  assert.ok(files.some(f => f.path.endsWith('package.json')));
});

test('passes strict good package', () => {
  const report = auditPackageSize('examples/good', { profile: 'strict', failOnWarning: true });
  assert.equal(report.ok, true);
  assert.equal(report.grade, 'A');
  assert.ok(report.publishFileCount > 0);
});

test('fails bad package with secrets and broken entrypoints', () => {
  const report = auditPackageSize('examples/bad', { profile: 'basic' });
  assert.equal(report.ok, false);
  assert.match(report.errors.join('\n'), /main points to a missing file/);
  assert.match(report.errors.join('\n'), /bin points to a missing file/);
  assert.match(report.errors.join('\n'), /Potential secret/);
});

test('warns about missing files allowlist and publish junk', () => {
  const report = auditPackageSize('examples/bad', { profile: 'basic' });
  assert.match(report.warnings.join('\n'), /no files allowlist/);
  assert.match(report.warnings.join('\n'), /Test\/coverage/);
  assert.match(report.warnings.join('\n'), /Source maps/);
});

test('formats reports', () => {
  const report = auditPackageSize('examples/good');
  assert.doesNotThrow(() => JSON.parse(formatReport(report, 'json')));
  assert.match(formatReport(report, 'markdown'), /NPM Package Size Doctor Report/);
});
