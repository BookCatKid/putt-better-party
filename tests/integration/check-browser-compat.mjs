import assert from 'node:assert/strict';
import { connect, waitFor } from './cdp.mjs';

const base = process.env.BASE || 'http://127.0.0.1:8789';
const debug = 'http://127.0.0.1:9239';
const targets = await fetch(debug + '/json/list').then((response) => response.json());
const client = await connect(targets.find((target) => target.type === 'page'));

try {
  // Simulate an ordinary insecure HTTP LAN origin even when the runner is
  // localhost, which browsers treat as a potentially trustworthy origin.
  await client.call('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      Object.defineProperty(Crypto.prototype, 'randomUUID', {
        value: undefined, configurable: true,
      });
      window.__bpNativeUuidMissing = typeof crypto.randomUUID !== 'function';
    `,
  });

  await client.call('Page.navigate', { url: base + '/home' });
  await waitFor(client, 'typeof document.querySelector("#create")?.onclick === "function"');
  assert.equal(
    await client.evalJS('window.__bpNativeUuidMissing && typeof crypto.randomUUID === "function"'),
    true,
    'the page must install secure random UUIDs before its application runs',
  );

  await client.evalJS('document.querySelector("#create").click()');
  await waitFor(client, 'location.pathname.startsWith("/party/")');
  await waitFor(client, '!!document.querySelector("input[placeholder=\\"Your name\\"]")');
  assert.equal(
    await client.evalJS('window.__bpNativeUuidMissing && typeof crypto.randomUUID === "function"'),
    true,
    'the pinned party client must receive the fallback before loading',
  );

  await client.evalJS(`
    (() => {
      const name = document.querySelector('input[placeholder="Your name"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(name, 'LAN Client');
      name.dispatchEvent(new Event('input', { bubbles: true }));
    })()
  `);
  await waitFor(
    client,
    '[...document.querySelectorAll("button")].some(button => button.textContent === "Join" && !button.disabled)',
  );
  await client.evalJS(
    '[...document.querySelectorAll("button")].find(button => button.textContent === "Join").click()',
  );
  await waitFor(
    client,
    '(async()=>{const party=(await import("/assets/runtime-B1o-3aWy.js")).E.state;return party.isHost && party.bpConnected && party.mapReady && !document.querySelector(".bp-party-loading")})()',
    45000,
  );
  assert.equal(client.events.filter((event) => event.type === 'exception').length, 0);
  console.log('HTTP LAN client joined and prepared a party with native randomUUID unavailable');
} finally {
  client.close();
}
