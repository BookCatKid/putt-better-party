import { connect, waitFor } from './cdp.mjs';
import { closePlaylistEditor, openPlaylistEditor } from './playlist-editor.mjs';
import assert from 'node:assert/strict';
const base = process.env.BASE || 'http://127.0.0.1:8789';
const debug = 'http://127.0.0.1:9239';
const client = await connect(
  (await fetch(debug + '/json/list').then((response) => response.json())).find(
    (target) => target.type === 'page',
  ),
);
const state = '(await import("/assets/runtime-B1o-3aWy.js")).E.state';
const expect = (cond) =>
  waitFor(
    client,
    `(async()=>{const s=${state};return (${cond})&&!document.querySelector(".bp-party-loading")})()`,
    25000,
  );
const click = (label) =>
  client.evalJS(
    `[...document.querySelectorAll("button")].find(b=>b.textContent===${JSON.stringify(label)}||b.getAttribute("aria-label")===${JSON.stringify(label)})?.click()`,
  );
try {
  await client.call('Page.navigate', { url: base + '/home' });
  await waitFor(client, 'typeof document.querySelector("#create")?.onclick === "function"');
  await client.evalJS('document.querySelector("#create").click()');
  await waitFor(
    client,
    '[...document.querySelectorAll("input")].some(x=>x.placeholder==="Your name")',
  );
  await client.evalJS(
    '(()=>{let x=document.querySelector("input");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(x,"UI Test");x.dispatchEvent(new Event("input",{bubbles:true}));})()',
  );
  await waitFor(
    client,
    '[...document.querySelectorAll("button")].some(b=>b.textContent==="Join"&&!b.disabled)',
  );
  await click('Join');
  await expect('s.isHost&&s.mapReady');
  await client.evalJS(
    '(()=>{let x=document.querySelector("[aria-label=\\"Party map selection\\"]");x.value="picked";x.dispatchEvent(new Event("change",{bubbles:true}));})()',
  );
  await openPlaylistEditor(client);
  await waitFor(client, 'document.querySelectorAll(".bp-catalog-scroll li img").length>=24');
  await waitFor(
    client,
    '[...document.querySelectorAll(".bp-catalog-scroll li img")].filter(x=>x.complete&&x.naturalWidth>0).length>=2',
  );
  const info = await client.evalJS(
    '(()=>{let el=document.querySelector(".bp-catalog-scroll li"),img=el.querySelector("img"),grid=el.parentElement;return {cards:grid.children.length,columns:getComputedStyle(grid).gridTemplateColumns,image:img.naturalWidth,aspect:getComputedStyle(img).aspectRatio,background:getComputedStyle(document.querySelector(".bp-community")).backgroundColor}})()',
  );
  console.log('PASS community cards', info);
  assert.equal(info.cards, 24);
  await client.evalJS(
    '[...document.querySelectorAll("button")].find(b=>b.getAttribute("aria-label")?.startsWith("Add ")).click()',
  );
  await expect('s.config.selectedHoleIds.length===1');
  await waitFor(client, '!!document.querySelector(".bp-playlist-item img")');
  await client.evalJS(
    '[...document.querySelectorAll("button")].find(b=>b.getAttribute("aria-label")?.startsWith("Add ")).click()',
  );
  await expect('s.config.selectedHoleIds.length===2');
  await client.evalJS(
    '(async()=>{(await import("/assets/runtime-B1o-3aWy.js")).D({timerMs:60000,elimination:false})})()',
  );
  await expect('!s.config.elimination');
  await closePlaylistEditor(client);
  await click('Start party');
  await expect('s.phase==="playing"&&s.mapReady');
  await waitFor(client, '!!document.querySelector(".bp-party-status ul li .truncate")');
  // The ordinary headless window can be shorter than the compact-HUD
  // breakpoint. Measure the intrinsic desktop scoreboard at a real desktop
  // viewport, and exercise the collapsed layout separately at phone widths.
  await client.call('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await waitFor(client, 'innerWidth===1280&&innerHeight===800');
  const originalPlayerName = await client.evalJS(
    '(async()=> (await import("/assets/runtime-B1o-3aWy.js")).E.state.board.standings[0].name)()',
  );
  const measureLeaderboard = () =>
    client.evalJS(
      '(()=>{const hud=document.querySelector(".bp-party-status");const name=hud.querySelector("ul li .truncate");return {width:hud.getBoundingClientRect().width,maxWidth:parseFloat(getComputedStyle(hud).maxWidth),clipped:name.scrollWidth>name.clientWidth+1}})()',
    );
  const compact = await measureLeaderboard();
  await client.evalJS(
    '(async()=>{const store=(await import("/assets/runtime-B1o-3aWy.js")).E;store.setState(s=>({...s,board:{...s.board,standings:s.board.standings.map((row,i)=>i===0?{...row,name:"A moderately long tournament player"}:row)}}))})()',
  );
  await waitFor(
    client,
    'document.querySelector(".bp-party-status ul li .truncate")?.textContent.includes("moderately long")',
  );
  const expanded = await measureLeaderboard();
  assert(expanded.width > compact.width + 30, 'The HUD should grow for longer names');
  assert(!expanded.clipped, 'The HUD should not truncate names below its maximum width');
  assert(expanded.width <= 449, 'The HUD should stop growing at twice its original width');
  await client.evalJS(
    '(async()=>{const store=(await import("/assets/runtime-B1o-3aWy.js")).E;store.setState(s=>({...s,board:{...s.board,standings:s.board.standings.map((row,i)=>i===0?{...row,name:"An extraordinarily long tournament display name that exceeds the maximum panel width"}:row)}}))})()',
  );
  await waitFor(
    client,
    'document.querySelector(".bp-party-status ul li .truncate")?.textContent.includes("extraordinarily long")',
  );
  const capped = await measureLeaderboard();
  assert(capped.width >= 440 && capped.width <= 449, 'The HUD should cap at 28rem');
  assert(capped.clipped, 'Names longer than the allowed width should still truncate');
  await client.call('Emulation.setDeviceMetricsOverride', {
    width: 320,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await waitFor(client, 'innerWidth===320');
  const narrow = await measureLeaderboard();
  assert(narrow.width <= 305, 'The HUD must fit within a narrow viewport');
  await client.call('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await client.evalJS(
    '(async()=>{const store=(await import("/assets/runtime-B1o-3aWy.js")).E;store.setState(s=>({...s,board:{...s.board,standings:s.board.standings.map((row,i)=>i===0?{...row,name:' +
      JSON.stringify(originalPlayerName) +
      '}:row)}}))})()',
  );
  assert.equal(
    await client.evalJS(
      'document.querySelectorAll(".bp-leaderboard-eligibility, .bp-leaderboard-indicator").length',
    ),
    0,
    'The in-game HUD must not show leaderboard eligibility',
  );
  const rect = await client.evalJS(
    '(()=>{let a=document.querySelector(".bp-toolbar").getBoundingClientRect(),b=document.querySelector(".bp-party-status").getBoundingClientRect();return {toolbarBottom:a.bottom,statusTop:b.top}})()',
  );
  console.log('HUD bounds', rect);
  assert(rect.statusTop >= rect.toolbarBottom);
  if (!(await client.evalJS('!!document.querySelector(".bp-host-panel")'))) {
    await click('Party controls');
  }
  await waitFor(client, '!!document.querySelector(".bp-host-panel")');
  await click('+30s');
  // The extension must reach the client (about 90 s, not the original 60 s), and
  // the client's own window must never exceed what the server will accept - the
  // adapter trims a small safety margin so a shot at the very end is not sent and
  // then rejected.
  await expect('s.timerEndsAt-s.startAt<=90000&&s.timerEndsAt-s.startAt>=89500');
  console.log('PASS host time extension through UI');
  if (!(await client.evalJS('!!document.querySelector(".bp-host-panel")'))) {
    await click('Party controls');
  }
  await click('Skip level');
  await click('Confirm');
  await expect('s.holeIndex===1');
  console.log('PASS host skip through UI');
  await expect('s.phase==="playing"');
  if (!(await client.evalJS('!!document.querySelector(".bp-host-panel")'))) {
    await click('Party controls');
  }
  await click('End party');
  await click('Confirm');
  await expect('s.phase==="final"');
  await waitFor(
    client,
    'document.querySelector(".bp-player-leaderboard-result")?.dataset.status==="ineligible"',
  );
  assert.equal(
    await client.evalJS('document.querySelectorAll(".bp-extra-leaderboard-results").length'),
    0,
    'Individual standings display the per-player result inline',
  );
  assert.equal(
    await client.evalJS(
      'document.querySelectorAll(".bp-leaderboard-eligibility, .bp-leaderboard-indicator").length',
    ),
    0,
    'Final results must not show leaderboard eligibility',
  );
  // The badge is a renderer of the server's persisted status, not a
  // prediction based on the local scoreboard. Exercise every visible label.
  for (const [outcome, label] of [
    ['posted', 'Posted'],
    ['not-improved', 'Best kept'],
    ['ineligible', 'Ineligible'],
  ]) {
    await client.evalJS(
      '(async()=>{const store=(await import("/assets/runtime-B1o-3aWy.js")).E;store.setState(s=>({...s,leaderboardResults:s.leaderboardResults.map(result=>({...result,status:' +
        JSON.stringify(outcome) +
        '}))}))})()',
    );
    await waitFor(
      client,
      'document.querySelector(".bp-player-leaderboard-result")?.dataset.status===' +
        JSON.stringify(outcome),
    );
    assert(
      (
        await client.evalJS('document.querySelector(".bp-player-leaderboard-result").textContent')
      ).includes(label),
    );
  }
  await client.evalJS(
    '(async()=>{const store=(await import("/assets/runtime-B1o-3aWy.js")).E;store.setState(s=>({...s,leaderboardResults:s.leaderboardResults.map(result=>({...result,status:"error",detail:"Server storage is full."}))}))})()',
  );
  await waitFor(
    client,
    'document.querySelector(".bp-player-leaderboard-reason")?.textContent === "Server storage is full."',
  );
  assert(
    (
      await client.evalJS('document.querySelector(".bp-player-leaderboard-result").textContent')
    ).includes('Not saved'),
    'The failure reason must be visible without hovering over the leaderboard result',
  );
  console.log('PASS host end through UI');
} finally {
  console.log(
    'Browser errors',
    JSON.stringify(
      client.events
        .filter((event) => event.type === 'exception' || event.type === 'http')
        .slice(-10),
    ),
  );
  client.close();
}
