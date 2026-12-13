# Pinned putt.day client: December 2026

This document describes the **reviewed client captured on December 12, 2026**, not a generic or live version of putt.day. Every original asset is retained verbatim in `private-client/` and authenticated by `scripts/client-lock.json`. The former November snapshot analysis is preserved at [history/dependency-inventory-november-2026.md](history/dependency-inventory-november-2026.md).

## Complete archive and import graph

The capture at `captures/20261212-202732` contains **352 assets**: 141 entries under `/assets` (140 JavaScript modules and one stylesheet), 168 models, 36 audio clips, five sky images, and two top-level icons. `python3 scripts/verify-capture.py captures/20261212-202732` reported zero missing or mismatched files. `bun run prepare:client` verifies the hashes, then checks every discovered runtime model, sound, and other media reference against the lock before publishing generated assets to `web/`.

The entry has moved to `index-DLtiV-XW.js` with stylesheet `styles-DyWsVqf1.css`. The isolated application keeps the original React and router runtime, but replaces its hydration call with `scripts/client-bootstrap.js` and a local `/party/$code` and `/replays/$id` route table. The original `/party/$code` code now resides in `party._code-CsVOfThW.js`. `patch-client.py` verifies all replacement anchors against the immutable source.

## Binary-level module migrations

| Capability                  | December client                               | Relevant evidence                                                                                                                                                                           |
| --------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Piece registry              | `hazard-CdEbSz1B.js`                          | Maps 95 original tile/piece keys to GLBs, sockets and physics metadata; the same 95 keys are present in the earlier archived registry.                                                      |
| Scenery and decorations     | `Decor-DyzPchh6.js`                           | Dynamically maps decoration names to model filenames. The new capture contains **49 additional referenced decoration models**, including rivers, cliffs, bridges, stone variants and props. |
| Course validation           | `sweep-DX6AasMU.js`                           | `p` validates the specification; `d` sanitizes it, used by `src/upstream/client-adapter.ts`.                                                                                                |
| Game canvas                 | `GameCanvas-Dp5_D-Sc.js`                      | Owns game scene wiring and party-state integration.                                                                                                                                         |
| Moving ball                 | `convert-CdfKMYkw.js`                         | Ball component relocated out of the game canvas. The adapter installs a one-time initial tee placement without rewriting native shot integration.                                           |
| Physics / scene / animation | `Overlays-1csfaxv9.js`, `physics-mCl7Tz05.js` | Original Rapier physics, collision, stepped animation and machinery remain in their original binaries.                                                                                      |
| In-game controls            | `GameRoot-CeayFVAQ.js`                        | Original leaderboard, scoreboard and controls with renamed lexical bindings.                                                                                                                |
| Replays                     | `Replay3D-DUC5tVmn.js`                        | Original 3D course renderer; adapted multiplayer renderer shares its course scene, clock, models and device animations.                                                                     |
| Audio                       | `audio-B4WPYQfK.js`                           | Sound preload table (36 clips) was relocated from GameRoot.                                                                                                                                 |

The newer renderer also splits environment, graphics safety, loading and particle effects into `SunLight-*.js`, `graphics-*.js`, `WebGLGate-*.js`, `Progress-*.js` and `Particles-*.js`. They must be mapped by their actual exports and behavior, not by inherited single-letter variable names. In particular the new `editorPracticeStart-*` export `c` requires a level and cannot be substituted for the old graphics-safety callback.

## Backend compatibility

The public catalog, detail and statistics function identifiers were compared directly against the new `index-DLtiV-XW.js` and are unchanged. Better Party still requests community courses from putt.day, validates their public visibility and full specifications, and passes accepted levels to the new original client renderer.

An upstream capture does **not** automatically change production. The workflow is to capture, verify the complete manifest, reverse the modified binaries, update pinned patch anchors, rebuild from the immutable archive, run protocol/gameplay/replay regressions, and only then publish and deploy a reviewed commit.
