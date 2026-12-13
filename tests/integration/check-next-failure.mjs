import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { connect, waitFor } from './cdp.mjs';

/**
 * Recovery through the actual host UI and a real guest WebSocket.
 * Next-hole prefetch is deliberately silent. Fail both the speculative
 * prefetch (call 1) and the visible hole-boundary load (call 2); the host's
 * retry (call 3) must recover. This exercises the server's actual lazy load
 * state machine rather than manually setting error fields.
 *
 * A second headless WebGL renderer is unnecessary: guest participation and
 * snapshots are asserted directly over the original WebSocket protocol.
 */
const base = 'http://127.0.0.1:8792';
const debug = 'http://127.0.0.1:9239';
const runtime = '(await import("/assets/runtime-B1o-3aWy.js"))';
const folder = await mkdtemp(path.join(tmpdir(), 'better-party-next-failure-'));
const request = async (route, body) => {
  const response = await fetch(base + route, {
    method: 'POST',
    headers: { origin: base, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  assert(response.ok, JSON.stringify(result));
  return result;
};

let server;
let guest;
let client;

try {
  server = Bun.spawn(['bun', 'src/server.ts'], {
    env: {
      ...process.env,
      PORT: '8792',
      BP_DB: path.join(folder, 'rooms.sqlite'),
      BP_TEST_FAIL_MAP_FETCH_CALL: '1,2',
    },
    stdout: 'inherit',
    stderr: 'inherit',
  });

  const healthyBefore = Date.now() + 30000;
  while (true) {
    try {
      if ((await fetch(base + '/health')).ok) {
        break;
      }
    } catch {}
    assert(Date.now() < healthyBefore, 'Fault-injection service did not start');
    await Bun.sleep(50);
  }

  const targets = await fetch(debug + '/json/list').then((response) => response.json());
  client = await connect(targets.find((target) => target.type === 'page'));
  const state = (condition, timeout = 45000) =>
    waitFor(
      client,
      '(async()=>{const r=' +
        runtime +
        ',s=r.E.state,g=r.m.state;return (' +
        condition +
        ')&&!document.querySelector(".bp-party-loading")})()',
      timeout,
    );
  const read = () =>
    client.evalJS(
      '(async()=>{const r=' +
        runtime +
        ',s=r.E.state;return {phase:s.phase,index:s.holeIndex,ids:s.config.selectedHoleIds,nextError:s.nextError,preparing:s.preparing,mapReady:s.mapReady}})()',
    );
  const click = (text) =>
    client.evalJS(
      '[...document.querySelectorAll("button")].find(b=>b.textContent===' +
        JSON.stringify(text) +
        ')?.click()',
    );
  const giveUp = async () => {
    await client.call('Page.bringToFront');
    await waitFor(
      client,
      '[...document.querySelectorAll("button")].some(b=>b.textContent==="Give up")',
    );
    await click('Give up');
    await click('Yes');
    await state('g.phase==="forfeit"');
  };

  await client.call('Page.navigate', { url: base + '/home' });
  await waitFor(client, 'typeof document.querySelector("#create")?.onclick==="function"');
  await client.evalJS('document.querySelector("#create").click()');
  await waitFor(client, 'document.querySelector("input")?.placeholder==="Your name"');
  await client.evalJS(
    '(()=>{const el=document.querySelector("input");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,"Recovery host");el.dispatchEvent(new Event("input",{bubbles:true}))})()',
  );
  await click('Join');
  await state('s.isHost&&s.bpConnected&&s.mapReady&&!!g.level');

  const credentials = await client.evalJS(
    '(async()=>{const r=' +
      runtime +
      ',s=r.E.state;return {code:s.code,uid:s.self.uid,session:s.self.session,host:sessionStorage.getItem("bp.host."+s.code)}})()',
  );

  const catalog = await fetch(base + '/api/catalog?sort=new&offset=0').then((response) =>
    response.json(),
  );
  assert(catalog.holes?.length, 'No public course in catalogue');
  const selected = catalog.holes[0].id;
  const imported = await request('/api/import-playlist', {
    ...credentials,
    ids: [selected, selected],
  });
  assert.equal(imported.holes.length, 1, 'Import is de-duplicated but playlist retains repeats');
  await client.evalJS('(async()=>{const r=' + runtime + ';r.D({elimination:false})})()');
  await state(
    's.config.mapSource==="picked"&&s.config.selectedHoleIds.length===2&&!s.config.elimination',
  );

  const identity = await request('/api/join', {
    code: credentials.code,
    name: 'Recovery guest',
  });
  let guestSnapshot;
  guest = new WebSocket(base.replace('http', 'ws') + '/ws/party/' + credentials.code, {
    headers: { origin: base },
  });
  guest.onmessage = (event) => {
    const frame = JSON.parse(event.data);
    if (frame.t === 'party') {
      guestSnapshot = frame;
    }
  };
  await new Promise((resolve, reject) => {
    guest.onopen = resolve;
    guest.onerror = reject;
  });
  guest.send(JSON.stringify({ t: 'join', ...identity, protocol: 2, instance: 'recovery-fixture' }));

  const guestState = async (predicate, timeout = 30000) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (guestSnapshot && predicate(guestSnapshot)) {
        return guestSnapshot;
      }
      await Bun.sleep(25);
    }
    throw Error(
      'Guest state timeout: ' +
        JSON.stringify({
          phase: guestSnapshot?.phase,
          hole: guestSnapshot?.holeIndex,
          error: guestSnapshot?.nextError,
        }),
    );
  };
  await guestState((snapshot) => snapshot.phase === 'lobby');
  await state('s.roster.length===2');

  await click('Start party');
  await state('s.phase==="playing"&&s.holeIndex===0&&s.mapReady&&!!g.level');
  await guestState((snapshot) => snapshot.phase === 'playing');
  assert.equal((await read()).ids.length, 2);

  guest.send(JSON.stringify({ t: 'forfeit' }));
  await giveUp();
  await state('s.phase==="hole-results"&&!!s.nextError', 30000);
  const failure = await read();
  assert.match(failure.nextError, /Injected next-course fetch failure/);
  await guestState((snapshot) => snapshot.phase === 'hole-results' && !!snapshot.nextError);

  await client.call('Page.bringToFront');
  await client.evalJS(`document.querySelector('button[aria-label="Party controls"]')?.click()`);
  await waitFor(
    client,
    '[...document.querySelectorAll("button")].some(b=>b.textContent==="Retry next hole")',
  );
  assert.equal(
    await client.evalJS(
      '[...document.querySelectorAll("button")].some(b=>b.textContent==="Skip unloaded hole")',
    ),
    true,
  );
  await click('Retry next hole');
  await state('s.phase==="playing"&&s.holeIndex===1&&s.mapReady&&!s.nextError', 45000);
  await guestState(
    (snapshot) => snapshot.phase === 'playing' && snapshot.holeIndex === 1 && !snapshot.nextError,
    45000,
  );

  console.log(
    'PASS next-hole prefetch failure, visible boundary error, host retry and second-round recovery',
  );

  guest.send(JSON.stringify({ t: 'forfeit' }));
  await giveUp();
  await state('s.phase==="final"', 30000);
  await guestState((snapshot) => snapshot.phase === 'final', 30000);
  assert.equal(
    client.events.filter((event) => event.type === 'exception').length,
    0,
    JSON.stringify(client.events.filter((event) => event.type === 'exception')),
  );
  console.log('PASS match completed after recovery');
} finally {
  guest?.close();
  client?.close();
  if (server) {
    server.kill();
    await server.exited;
  }
  await rm(folder, { recursive: true, force: true }).catch(() => {});
}
