import assert from 'node:assert/strict';
import { connect, waitFor } from './cdp.mjs';

const base = process.env.BASE || 'http://127.0.0.1:8789';
const target = (
  await fetch('http://127.0.0.1:9239/json/list').then((response) => response.json())
).find((entry) => entry.type === 'page');
const client = await connect(target);
const runtime = '(await import("/assets/runtime-DL2fiDAQ.js")).E.state';
const state = (predicate) =>
  waitFor(client, `(async()=>{const s=${runtime};return ${predicate}})()`, 45000);
let guest;
try {
  await client.call('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      window.bpTagDraws = [];
      const nativeFillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
        if (this.canvas.width === 192 && this.canvas.height === 64) {
          window.bpTagDraws.push(String(text));
        }
        return nativeFillText.call(this, text, ...args);
      };
      const NativeSocket = window.WebSocket;
      window.WebSocket = class extends NativeSocket {
        constructor(...args) {
          super(...args);
          if (String(args[0]).includes('/ws/party/')) window.bpPartySocket = this;
        }
      };
    `,
  });
  await client.call('Page.navigate', { url: base + '/home' });
  await waitFor(client, 'typeof document.querySelector("#create")?.onclick==="function"');
  await client.evalJS('document.querySelector("#create").click()');
  await waitFor(client, 'document.querySelector("input")?.placeholder==="Your name"');
  await client.evalJS(
    `(()=>{const field=document.querySelector('input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'Putt host');
    field.dispatchEvent(new Event('input',{bubbles:true}));})()`,
  );
  await client.evalJS(
    '[...document.querySelectorAll("button")].find((button)=>button.textContent==="Join").click()',
  );
  await state('s.active && s.phase==="lobby" && s.bpConnected');
  const code = await client.evalJS('document.querySelector(".bp-dashboard-code").textContent');
  const joined = await fetch(base + '/api/join', {
    method: 'POST',
    headers: { origin: base, 'content-type': 'application/json' },
    body: JSON.stringify({ code, name: 'Putt guest' }),
  });
  assert.equal(joined.status, 200);
  const identity = await joined.json();
  guest = new WebSocket(base.replace('http', 'ws') + '/ws/party/' + code, {
    headers: { origin: base },
  });
  await new Promise((resolve, reject) => {
    guest.onopen = resolve;
    guest.onerror = reject;
  });
  guest.send(
    JSON.stringify({ t: 'join', ...identity, protocol: 2, instance: 'putts-browser-check' }),
  );
  await state('s.roster.some((player)=>player.uid===' + JSON.stringify(identity.uid) + ')');
  await client.evalJS(
    '(async()=>{(await import("/assets/runtime-DL2fiDAQ.js")).D({holes:1,randomHoles:1,elimination:false})})()',
  );
  await state('s.config.holes===1 && s.config.elimination===false');
  await client.evalJS(
    '[...document.querySelectorAll("button")].find((button)=>button.textContent==="Start party").click()',
  );
  await state('s.phase==="playing" && s.mapReady');
  const initial = await client.evalJS(
    `(()=>{const state=(window.bpPartySocket?.readyState===WebSocket.OPEN);
    return {socket:state,tags:window.bpTagDraws.length};})()`,
  );
  assert.equal(initial.socket, true);
  const boardBefore = await client.evalJS(`(async()=>${runtime}.board.putts)()`);
  assert.equal(boardBefore.find((player) => player.uid === identity.uid).strokes, 0);
  guest.send(JSON.stringify({ t: 'prog', st: 3 }));
  await state(
    's.board?.putts?.find((player)=>player.uid===' +
      JSON.stringify(identity.uid) +
      ')?.strokes===3',
  );
  await waitFor(
    client,
    '[...document.querySelectorAll(".bp-party-status .bp-current-putts")].some((el)=>el.textContent.includes("3"))',
  );
  const labelCount = await client.evalJS('window.bpTagDraws.filter((text)=>text==="3").length');
  assert(labelCount > 0, 'The live 3D nametag should draw the guest putt count');
  console.log('PASS live guest strokes appear in the existing HUD and 3D nametag');
  const match = await client.evalJS(
    `(async()=>{const s=${runtime};return {id:s.matchId,par:s.currentMap.par}})()`,
  );
  guest.send(JSON.stringify({ f: 1, s: 3, p: match.par, matchId: match.id, holeIndex: 0 }));
  await client.evalJS(
    '(()=>window.bpPartySocket.send(JSON.stringify({f:1,s:2,p:' +
      match.par +
      ',matchId:' +
      JSON.stringify(match.id) +
      ',holeIndex:0})))()',
  );
  await state('s.phase==="hole-results"');
  const after = await client.evalJS(
    `(()=>[...document.querySelectorAll('.bp-round-putts')].map((item)=>item.textContent))()`,
  );
  assert(after.includes('3 putts'), JSON.stringify(after));
  assert(after.includes('2 putts'), JSON.stringify(after));
  console.log('PASS existing between-hole rows show individual scores');
} finally {
  guest?.close();
  client.close();
}
