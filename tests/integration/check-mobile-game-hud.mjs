import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { connect, waitFor, pause } from './cdp.mjs';

// Browser geometry, not a screenshot's subjective appearance. This audit uses
// the actual party renderer, including real WebSocket guests and 10+ standings
// rows. In-game controls must remain usable on phone portrait and landscape.
const base = process.env.BASE || 'http://127.0.0.1:8801';
const output = process.env.MOBILE_AUDIT_DIR || '/tmp/bp-mobile-audit';
const debug = 'http://127.0.0.1:9239';
mkdirSync(output, { recursive: true });
const targets = await fetch(debug + '/json/list').then((response) => response.json());
const client = await connect(targets.find((target) => target.type === 'page'));
const runtime = '(await import("/assets/runtime-B1o-3aWy.js"))';
const view = (width, height) =>
  client.call('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 700,
  });
const state = (condition, timeout = 60000) =>
  waitFor(
    client,
    '(async()=>{const r=' +
      runtime +
      ',s=r.E.state,g=r.m.state;return (' +
      condition +
      ')&&!document.querySelector(".bp-party-loading")})()',
    timeout,
  );
const click = (name) =>
  client.evalJS(
    '[...document.querySelectorAll("button")].find(b=>b.textContent===' +
      JSON.stringify(name) +
      ')?.click()',
  );
const inspect = () =>
  client.evalJS(
    `(()=>{
    const rect=(selector)=>{
      const el=document.querySelector(selector); if(!el)return null;
      const r=el.getBoundingClientRect(),style=getComputedStyle(el);
      return {x:+r.x.toFixed(1),y:+r.y.toFixed(1),w:+r.width.toFixed(1),h:+r.height.toFixed(1),
        visible:style.display!=='none'&&style.visibility!=='hidden', scroll:el.scrollHeight>el.clientHeight+2};
    };
    const hud=rect('.bp-party-status'), toggle=document.querySelector('.bp-standings-toggle');
    const innerWidth=document.documentElement.clientWidth;
    const documentOverflow=document.documentElement.scrollWidth-innerWidth;
    const actions=[...document.querySelectorAll('.bp-dashboard-actions button')].map(el=>{
      const r=el.getBoundingClientRect();return {text:el.textContent,fit:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth};
    });
    return {width:innerWidth,height:innerHeight,overflow:documentOverflow,toolbar:rect('.bp-toolbar'),
      hud, standRows:document.querySelectorAll('.bp-party-status ul li').length,
      toggle:toggle?{visible:getComputedStyle(toggle).display!=='none',expanded:toggle.getAttribute('aria-expanded'),text:toggle.textContent}:null,
      panel:rect('.bp-dashboard'),header:rect('.bp-dashboard-header'),body:rect('.bp-dashboard-body'),
      courses:rect('.bp-dashboard-courses'),players:rect('.bp-dashboard-players'),
      rules:rect('.bp-dashboard-rules'),settings:rect('.bp-dashboard-settings'),
      actions, dialog:rect('.bp-playlist-dialog'), pickerHeader:rect('.bp-playlist-dialog-header'),
      catalog:rect('.bp-catalog-scroll'), playlist:rect('.bp-playlist-scroll'),
      hostPanel:rect('.bp-host-panel')};
    })()`,
  );
const snapshot = async (file) => {
  await pause(300);
  const shot = await client.call('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(output, file), Buffer.from(shot.data, 'base64'));
};
const record = async (phase, width, height, file) => {
  await view(width, height);
  await pause(180);
  const data = await inspect();
  console.log('MOBILE_LAYOUT', JSON.stringify({ phase, ...data }));
  assert(data.overflow <= 1, 'Horizontal document overflow at ' + phase + ' ' + width);
  if (file) {
    await snapshot(file);
  }
  return data;
};
const guests = [];
try {
  await view(390, 844);
  await client.call('Page.navigate', { url: base + '/home' });
  await waitFor(client, 'typeof document.querySelector("#create")?.onclick==="function"');
  await record('home', 320, 568, 'home-320.png');
  await record('home', 390, 844, 'home-390.png');

  await client.evalJS('document.querySelector("#create").click()');
  await waitFor(client, 'document.querySelector("input")?.placeholder==="Your name"');
  await client.evalJS(
    '(()=>{const el=document.querySelector("input");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,"Layout host");el.dispatchEvent(new Event("input",{bubbles:true}))})()',
  );
  await click('Join');
  await state('s.isHost&&s.bpConnected&&s.mapReady');
  const code = await client.evalJS('location.pathname.split("/").at(-1)');

  async function joinGuest(index) {
    const response = await fetch(base + '/api/join', {
      method: 'POST',
      headers: { origin: base, 'content-type': 'application/json' },
      body: JSON.stringify({ code, name: 'Mobile player ' + index }),
    });
    assert(response.ok, 'Guest identity failed');
    const identity = await response.json();
    const guest = new WebSocket(base.replace('http', 'ws') + '/ws/party/' + code, {
      headers: { origin: base },
    });
    guests.push(guest);
    await new Promise((resolve, reject) => {
      guest.onopen = resolve;
      guest.onerror = reject;
    });
    guest.send(
      JSON.stringify({ t: 'join', ...identity, protocol: 2, instance: 'mobile-' + index }),
    );
  }

  for (let index = 0; index < 12; index++) {
    await joinGuest(index);
  }
  await state('s.roster.length===13');
  const lobbyHudHidden = await client.evalJS(
    '[...document.querySelectorAll("[data-overview-hud=top], [data-overview-hud=bottom]")].every(el=>getComputedStyle(el).visibility==="hidden")',
  );
  assert(lobbyHudHidden, 'Original game stroke/par HUD must not appear in the party lobby');

  for (const [width, height, file] of [
    [320, 568, 'lobby-320.png'],
    [390, 844, 'lobby-390.png'],
    [568, 320, 'lobby-landscape.png'],
  ]) {
    const layout = await record('lobby', width, height, file);
    assert(layout.panel && layout.panel.w <= width + 1 && layout.panel.h <= height + 1);
    assert(
      Math.abs(layout.panel.y + layout.panel.h - height) <= 1,
      'Mobile lobby should form a bottom sheet rather than float in empty space',
    );
    assert(
      layout.actions.every((action) => action.fit),
      'Lobby action inaccessible at ' + width,
    );
  }

  await view(390, 844);
  for (const [index, panel] of [
    [1, '.bp-dashboard-players'],
    [2, '.bp-dashboard-rules'],
    [3, '.bp-dashboard-settings'],
    [0, '.bp-dashboard-courses'],
  ]) {
    await client.evalJS(
      'document.querySelectorAll(".bp-dashboard-mobile-nav button")[' + index + '].click()',
    );
    await waitFor(
      client,
      'document.querySelector(' + JSON.stringify(panel) + ')?.dataset.mobileActive==="true"',
    );
    assert(
      await client.evalJS(
        'getComputedStyle(document.querySelector(' + JSON.stringify(panel) + ')).display!=="none"',
      ),
      'Lobby panel must be visible when selected: ' + panel,
    );
  }
  await view(390, 844);
  await client.evalJS(
    '(()=>{const el=document.querySelector("select[aria-label=\'Party map selection\']");el.value="picked";el.dispatchEvent(new Event("change",{bubbles:true}))})()',
  );
  await state('s.config.mapSource==="picked"');
  await waitFor(
    client,
    '[...document.querySelectorAll("button")].some(b=>b.textContent==="Edit playlist")',
  );
  await click('Edit playlist');
  await waitFor(client, 'document.querySelector(".bp-playlist-dialog")?.open', 30000);
  await record('playlist', 390, 844, 'playlist-390.png');
  await record('playlist', 320, 568, 'playlist-320.png');
  await click('Done');
  await waitFor(client, '!document.querySelector(".bp-playlist-dialog[open]")');
  await client.evalJS(
    '(async()=>{const r=' +
      runtime +
      ';r.D({mapSource:"random",holes:1,timerMs:120000,elimination:false})})()',
  );
  await state('s.config.mapSource==="random"&&s.config.holes===1');
  await view(390, 844);
  await click('Start party');
  await state(
    's.phase==="playing"&&s.mapReady&&!!document.querySelector(".bp-party-status")',
    90000,
  );
  await waitFor(client, 'document.querySelectorAll(".bp-party-status ul li").length>=10', 30000);

  for (const [width, height, file] of [
    [320, 568, 'game-320.png'],
    [390, 844, 'game-390.png'],
    [430, 932, 'game-430.png'],
    [568, 320, 'game-landscape.png'],
    [844, 390, 'game-wide.png'],
  ]) {
    const metrics = await record('game', width, height, file);
    assert(metrics.toggle?.visible, 'Mobile standings must have an accessible toggle');
    if (metrics.toggle.visible) {
      assert(metrics.toggle.expanded === 'false', 'Mobile standings should begin collapsed');
      assert(
        metrics.hud.h <= Math.max(128, height * 0.34),
        'Collapsed scoreboard obscures gameplay',
      );
      await click(metrics.toggle.text);
      await waitFor(
        client,
        'document.querySelector(".bp-standings-toggle")?.getAttribute("aria-expanded")==="true"',
      );
      const expanded = await inspect();
      console.log('MOBILE_EXPANDED', JSON.stringify({ width, height, hud: expanded.hud }));
      await snapshot('expanded-' + width + '.png');
      assert(expanded.hud.h <= height * 0.75, 'Expanded leaderboard extends beyond play area');
      await client.evalJS('document.querySelector(".bp-standings-toggle").click()');
      await waitFor(
        client,
        'document.querySelector(".bp-standings-toggle")?.getAttribute("aria-expanded")==="false"',
      );
    }
  }

  console.log('PASS mobile lobby, picker, gameplay, and expanded standings in phone sizes');
} finally {
  for (const guest of guests) {
    guest.close();
  }
  client.close();
}
