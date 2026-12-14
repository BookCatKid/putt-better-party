import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');

/**
 * Exercise the actual Python installer with an injected fake downloader. No
 * upstream requests are made in this suite. These scenarios are deliberately
 * independent of the checked-out 352-file cache.
 */
test('pinned client cache accepts only exact bytes and never silently updates', () => {
  const scenarios = String.raw`
import hashlib
import importlib.util
import json
import tempfile
from pathlib import Path

script = Path('scripts/ensure-client.py')
spec = importlib.util.spec_from_file_location('pinned_client', script)
assert spec is not None and spec.loader is not None
client = importlib.util.module_from_spec(spec)
spec.loader.exec_module(client)

def sha(data):
    return hashlib.sha256(data).hexdigest()

a = b'original pinned JavaScript bytes'
b = b'original pinned model bytes'
manifest = {
    '/assets/index-VERSION1.js': sha(a),
    '/models/minigolf/straight.glb': sha(b),
}
calls = []

def fetcher(path):
    calls.append(path)
    return { '/assets/index-VERSION1.js': a, '/models/minigolf/straight.glb': b }[path]

with tempfile.TemporaryDirectory() as folder:
    cache = Path(folder)
    assert client.ensure_snapshot(cache, manifest, fetcher=fetcher) == (2, 2)
    assert set(calls) == set(manifest)
    calls.clear()

    # Complete verified caches are strictly offline.
    assert client.ensure_snapshot(cache, manifest, fetcher=fetcher) == (2, 0)
    assert calls == []

    # Existing corrupted bytes are a hard error and are never overwritten.
    bad = cache / 'assets/index-VERSION1.js'
    bad.write_bytes(b'different code')
    try:
        client.ensure_snapshot(cache, manifest, fetcher=fetcher)
        raise AssertionError('accepted a changed original')
    except client.PinnedClientError as exc:
        assert 'WRONG PINNED CLIENT' in str(exc)
    assert bad.read_bytes() == b'different code'
    assert calls == []

    bad.write_bytes(a)
    assert client.ensure_snapshot(cache, manifest, offline=True) == (2, 0)

with tempfile.TemporaryDirectory() as folder:
    cache = Path(folder)
    try:
        client.ensure_snapshot(cache, manifest, fetcher=fetcher, offline=True)
        raise AssertionError('missing offline data was accepted')
    except client.PinnedClientError as exc:
        assert 'cache incomplete' in str(exc)
    assert list(cache.iterdir()) == []

with tempfile.TemporaryDirectory() as folder:
    cache = Path(folder)
    # Missing originals must be staged and validated as a *complete batch*
    # before any asset is installed, not partially cached before a 404.
    def unavailable(path):
        if path.endswith('straight.glb'):
            raise RuntimeError('HTTP 404')
        return a

    try:
        client.ensure_snapshot(cache, manifest, fetcher=unavailable)
        raise AssertionError('accepted a partially available historical build')
    except client.PinnedClientError as exc:
        assert 'exact locked version' in str(exc)
    assert not (cache/'assets/index-VERSION1.js').exists()

with tempfile.TemporaryDirectory() as folder:
    cache = Path(folder)
    def tampered(_path):
        return b'unpinned replacement'

    try:
        client.ensure_snapshot(cache, manifest, fetcher=tampered)
        raise AssertionError('accepted a different upstream version')
    except client.PinnedClientError as exc:
        assert 'WRONG UPSTREAM VERSION' in str(exc)
    assert not (cache/'assets/index-VERSION1.js').exists()

# Manifest verification includes exact paths, sha format and traversal guards.
with tempfile.TemporaryDirectory() as folder:
    lock = Path(folder)/'lock.json'
    lock.write_text(json.dumps({'/assets/../evil.js': sha(a)}))
    try:
        client.read_manifest(lock)
        raise AssertionError('accepted a path traversal')
    except client.PinnedClientError:
        pass

    lock.write_text(json.dumps({'/assets/good-V1abcdef.js': 'not-a-sha'}))
    try:
        client.read_manifest(lock)
        raise AssertionError('accepted an unpinned file')
    except client.PinnedClientError:
        pass

assert client.pin_id(b'abc') == sha(b'abc')[:16]
print('All offline pinning and cache-integrity scenarios passed')
`;
  const result = spawnSync('python3', ['-c', scenarios], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toContain('offline pinning and cache-integrity');
});

test('current manifest is always verified before patching the local client', () => {
  const preparer = readFileSync(join(root, 'scripts/prepare-client.py'), 'utf8');
  const patcher = readFileSync(join(root, 'scripts/patch-client.py'), 'utf8');
  expect(preparer).toContain('scripts/ensure-client.py');
  expect(preparer.indexOf('scripts/ensure-client.py')).toBeLessThan(
    preparer.indexOf('Verified all {len(hashes)} archived asset hashes'),
  );
  expect(patcher).toContain('build_hash.update(lock_bytes)');
  expect(patcher).toContain('"upstreamPin": upstream_pin');
});
