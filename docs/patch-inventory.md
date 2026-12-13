# December 2026 client patch inventory

This inventory is for `scripts/client-lock.json` (352 pinned original assets). It documents the current generated-client compatibility layer and why its binary-level replacements are necessary. The detailed November inventory is retained at [history/patch-inventory-november-2026.md](history/patch-inventory-november-2026.md).

`python3 scripts/patch-client.py --check-anchors private-client` dry-runs exact patch bodies against the archived originals; missing or multiply matched anchors stop preparation. Original client bytes are never modified. `scripts/prepare-client.py` builds replacement files into staging and atomically publishes `web/` only when imports, hashes and syntax are consistent.

## Registered binary patches

| Original asset            | Patch                 | Intended behavior                                                                                                                                                   |
| ------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index-DLtiV-XW.js`       | `index_patch`         | Replace exactly one React hydration expression with `scripts/client-bootstrap.js`; retain the upstream React/router implementation.                                 |
| `party._code-CsVOfThW.js` | `route_patch`         | Route maps through the local verified public API; render the Better Party join, loading, dashboard and room shell.                                                  |
| `GameCanvas-Dp5_D-Sc.js`  | `transport_patch`     | Rebind websocket, scene readiness, ghost updates, spectator and follow-camera features to the migrated canvas. Implementation in `scripts/upgrade-canvas-patch.py`. |
| `convert-CdfKMYkw.js`     | `ball_patch`          | Add guarded initial tee placement and roster-based appearance to the relocated original ball component. Keeps the original physics and collision paths.             |
| `Overlays-1csfaxv9.js`    | `pause_physics_patch` | Pause the original physics/animation step consistently with server-controlled host pause state.                                                                     |
| `runtime-B1o-3aWy.js`     | `runtime_patch`       | Extend the original state machine for party snapshots, reconnects, host actions and authorized input gating.                                                        |
| `GameRoot-CeayFVAQ.js`    | `game_patch`          | Render Better Party's picker, lobby, scorecard, host controls, spectator HUD, countdowns, and roster data using verified December lexical bindings.                 |
| `Replay3D-DUC5tVmn.js`    | `replay_patch`        | Append elapsed-time multiplayer replay scene and timeline hooks to the original 3D replay module.                                                                   |

The shared `.css` extension appends `scripts/better-party.css` to `styles-DyWsVqf1.css`, without changing the archived style asset. The `sweep-DX6AasMU.js` validation closure is copied verbatim into the isolated server import directory and its unrelated entry imports resolve to an empty generated index stub.

## Reversed bindings that matter

- The original ball moved from `GameCanvas` to `convert`: `upgrade-canvas-patch.py` applies **separate** patches, with narrow anchors, and `upgrade-ball.js` implements initial placement/cosmetic selection in authored JavaScript. Physics stepping, forces, collisions and trajectories remain native.
- `GameRoot` has new symbol names for match HUD, lobby, results, and React state. A stale settings state setter caused a browser regression on opening Party controls; the new `Rt` component's `[ie,j]` state pair is mapped as `settingsOpen:ie, closeSettings:()=>j(false)`.
- The replay scene moved imports across `graphics`, `WebGLGate`, `SunLight`, `CourseEventDevices`, `Particles`, `Progress` and `editorPracticeStart`. `party-replay-scene.js` now uses `h` for theme, `v` for graphics settings, `_` for coarse pointer, `y` for forced-safe-mode, `E/T` for the WebGL wrappers, `S` for graphics monitoring, `f` for the render driver, `m` for the environment, `r` for Rapier, `x` for floor, `i` for pieces, `p` for decorations, `b` for effects, `g` for fallback and `B` for loading. The former `x()` graphics call was actually the new editor-practice function (which destructures `level`); reproducing the failure and mapping its actual exports fixed the replay route error.
- `GameRoot` and routing are patched against the **current original bundles**, not against guessed protocol responses. The current public upstream function identifiers were confirmed unchanged in the new index.

## Verification boundaries

`bun run check` enforces formatter, lint, TypeScript and offline room/asset tests. Browser regressions exercise actual input and the native renderer against an isolated temporary server: party admission, host controls, scorecards, reconnects, player ghosts, physical shots and replay capture/viewing. A passing test alone is not proof that every course works; new decoration models are covered separately by registry-derived asset completeness, and incompatibilities should be investigated in their source binaries before altering gameplay behavior.
