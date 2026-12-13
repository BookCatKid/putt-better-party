# Real-device acceptance — December 13, 2026

This is an **observed** acceptance record for Better Party's December client
build, not a claim of universal browser compatibility. The test used production
commit `1151320` (client build `52c3eca904fa912c`) for two real browsers,
and an isolated local server with the same executable for restart recovery.

## Devices and outcome

| Device                                   | Browser                     | Evidence                                                                                            | Outcome                                                                    |
| ---------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| MacBook Air                              | Safari 27.0.1 via WebDriver | Original WebGL canvas, party dashboard, two-round match, final scorecard, shareable 3D replay       | Passed the paths listed below                                              |
| Echo Show 15 (physical Fire OS 9 device) | Amazon Silk                 | ADB screen captures of actual rendered course and real touchscreen input                            | Joined Safari's match, scored a real hole-in-one, advanced to second round |
| iPhone 14 (physical, iOS 27.0)           | Safari                      | Paired on Wi-Fi, but `pymobiledevice3 webinspector opened-tabs` said “Web inspector is not enabled” | Not tested; requires Safari Web Inspector and Remote Automation            |
| Android Chrome                           | —                           | No physical Android Chrome device connected; the Echo Show runs Silk                                | Not tested                                                                 |

### Real multiplayer, not injected scores

Safari created a real production room, and Silk joined as a separate client.
The host imported two consecutive occurrences of the public community course
**hole in one** (`965b83ded2f945629ee832e5a36cf84d`), disabled elimination and
set a 90-second per-hole limit. The two WebGL renderers each loaded the original
course. Silk accepted a physical touchscreen swipe, recorded one stroke and
holed out. Safari's server-originated scoreboard displayed the result
(39.054 seconds) while the Safari host had not scored.

When Safari's host forfeited hole 1, both clients moved into **hole 2**, rendered
the course again as a fresh attempt, and preserved the previous scores. Silk
made a further real stroke. The round ultimately finalized with EchoGuest
8 strokes and the Safari host 14 over two holes; the final scorecard reflected
the scores.

### Recorded replay

The finalized match generated a replay link, and its public replay summary
contained **two rounds with both participant tracks marked recorded**. Safari
opened the replay page, found the original 3D canvas, player controls, pause,
map and both rounds. The page contained no “The replay hit a snag” error.

### Disconnect versus a new browser process

After the second-round touch test, forcibly terminating Silk made the
participant disconnected on Safari and the server kept the earlier earned
score. Relaunching Silk after force-stop displayed the name-entry page rather
than automatically recovering the identity. This is **not** evidence that a
normal transient network disconnect fails: force-stop destroys the page and
Silk's session-scoped credentials. The test specifically verifies score
preservation across that forced exit, not resumption of the old physics state.

### Real process restart

A separate Safari match used an isolated Bun listener and SQLite database
(`127.0.0.1:8816`). While the client was playing a two-course picked match,
the server received SIGTERM and was restarted against the same database. The
existing Safari page reconnected automatically with the host identity intact.
The room returned to the lobby with the same selected playlist and displayed:

> The server restarted. Your party and settings were recovered; start a new
> match when ready.

The interrupted hole was not restored mid-physics; that is the documented
recovery policy. Production was **not** restarted for this test.

### December hazards, new models and public-course coverage

The pinned original December validator preserves box/sphere/cylinder/cone
geometry, colored sides, off-grid tile placement, and overlays with
`kind:'hazard'` and `look:'water'/'lava'`, as checked by
`tests/december-geometry.test.js`.

A read-only catalog discovery enumerated **96** newly listed public courses,
fetched their actual validated specifications (no fetch failures), and found
**zero** containing the new `kind:'hazard'` overlay. Consequently, **physical
water/lava-zone gameplay is not verified** by this acceptance record. Maps named
“Magma Hazard” or “The Watering Hole” are not proof that the December-specific
zone implementation is used. Older portal, piston, jump and geyser mechanics
are separate.

## Remaining boundaries

- iPhone Safari and Android Chrome gameplay require those actual browsers to
  be available. Desktop emulation and Echo Silk cannot stand in for either.
- Extended multi-hour mobile sessions and complex moving-obstacle courses were
  not exercised in this real-device check.
- Safari on a plain HTTP LAN IP refused `crypto.randomUUID` because the page
  was not a secure context. Testing used the existing HTTPS public origin for
  the two-device session; Safari on loopback HTTP was sufficient for the
  isolated process-restart test. This is an environment/browser API constraint,
  and it deserves an explicit error for non-HTTPS LAN deployments.
- The public leaderboard is deliberately ineligible for manually selected
  matches. This two-round selected-course test therefore does **not** assert
  an eligible leaderboard entry.
- Existing headless-Chrome regressions may stall during repeated heavy 3D
  course loads. These real-device successes cover the paths above, **not all
  such rendering configurations**.

The repo's unit, protocol, original-asset integrity and targeted browser suites
remain the repeatable regression layer. Passing those suites by itself is not
proof that every untested phone, GPU, course or route behaves correctly.
