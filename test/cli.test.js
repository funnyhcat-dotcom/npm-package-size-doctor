import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const cli = join(root, 'bin', 'npm-package-size-doctor.js');

test('CLI exits non-zero for errors', () => {
  const result = spawnSync(process.execPath, [cli, join(root, 'examples/bad'), '--fail-on-error'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Errors:/);
});

test('CLI emits valid JSON', () => {
  const result = spawnSync(process.execPath, [cli, join(root, 'examples/bad'), '--format', 'json'], { encoding: 'utf8' });
  assert.equal(result.status, 0);
  const parsed = JSON.parse(result.stdout);
  assert.ok(parsed.errors.length >= 3);
  assert.ok(parsed.warnings.length >= 2);
});
