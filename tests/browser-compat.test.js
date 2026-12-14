import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import path from 'node:path';
import { ClientScriptAssets } from '../src/client-scripts.js';

const root = path.resolve(import.meta.dir, '..');
const assets = new ClientScriptAssets(path.join(root, 'scripts'));

test('HTTP LAN fallback produces cryptographically random RFC 4122 v4 identifiers', async () => {
  const cryptoApi = {
    calls: 0,
    getRandomValues(bytes) {
      this.calls += 1;
      for (let index = 0; index < bytes.length; index += 1) {
        bytes[index] = (index * 17 + this.calls) & 0xff;
      }
      return bytes;
    },
  };
  runInNewContext(await assets.javascriptFor('bp-browser-compat.js'), { crypto: cryptoApi });
  expect(typeof cryptoApi.randomUUID).toBe('function');

  const first = cryptoApi.randomUUID();
  const second = cryptoApi.randomUUID();
  expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(second).not.toBe(first);
  expect(cryptoApi.calls).toBe(2);
});

test('secure-context native randomUUID remains untouched', async () => {
  const native = () => 'native-uuid';
  const cryptoApi = {
    randomUUID: native,
    getRandomValues: () => {
      throw Error('unused');
    },
  };
  runInNewContext(await assets.javascriptFor('bp-browser-compat.js'), { crypto: cryptoApi });
  expect(cryptoApi.randomUUID).toBe(native);
});

test('a missing secure random generator never falls back to Math.random', async () => {
  const cryptoApi = {};
  runInNewContext(await assets.javascriptFor('bp-browser-compat.js'), { crypto: cryptoApi });
  expect(cryptoApi.randomUUID).toBeUndefined();
});

test('compatibility script precedes application modules on both party and home pages', () => {
  for (const file of ['src/home.html', 'src/http-routes.ts']) {
    const markup = readFileSync(path.join(root, file), 'utf8');
    const compat = markup.indexOf('<script src="/assets/bp-browser-compat.js"></script>');
    const application = markup.indexOf('<script type="module" src="/assets/');
    expect(compat).toBeGreaterThan(-1);
    expect(application).toBeGreaterThan(compat);
  }
});
