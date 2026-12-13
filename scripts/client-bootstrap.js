const bpRoot = Yn({ component: () => (0, A.jsx)(ar, {}) });
const bpHome = qn({
  getParentRoute: () => bpRoot,
  path: `/`,
  component: () => (location.replace('/home'), null),
});
const bpParty = qn({
  getParentRoute: () => bpRoot,
  path: `/party/$code`,
  component: N(() => import('./party._code-CsVOfThW.js'), 'component'),
});
const bpReplay = qn({
  getParentRoute: () => bpRoot,
  path: `/replays/$id`,
  component: N(() => import('./bp-replay-page.js'), 'component'),
});
const bpRouter = ur({
  routeTree: bpRoot.addChildren([bpHome, bpParty, bpReplay]),
  defaultPreload: false,
});
window.__TSS_START_OPTIONS__ = { serializationAdapters: [] };
(0, Tc.createRoot)(document.getElementById('app')).render((0, A.jsx)(pr, { router: bpRouter }));
