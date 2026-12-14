import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/** Source releases must stay GPL-only; the original game client is NOT in Git. */
const root = path.resolve(import.meta.dir, '..');
const lock = JSON.parse(readFileSync(path.join(root, 'scripts/client-lock.json'), 'utf8'));

function trackedPaths() {
  const result = spawnSync('git', ['ls-files', 'private-client'], {
    cwd: root,
    encoding: 'utf8',
  });
  expect(result.status, result.stderr).toBe(0);
  return result.stdout.split('\n').filter(Boolean);
}

test('no original client asset is tracked in the public Git tree', () => {
  expect(trackedPaths()).toEqual([]);
});

test('the source-only repo retains the exact original-client checksum manifest', () => {
  expect(Object.keys(lock).length).toBeGreaterThan(300);
  for (const [name, digest] of Object.entries(lock)) {
    expect(name.startsWith('/')).toBe(true);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
  }
});
