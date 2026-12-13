# Unannounced client changes (November 16 → December 12, 2026)

This is an inventory of **observable client changes** that were not explicitly
described in the `#game-updates` posts supplied for June 21–December 11, 2026.
It does not imply they were intended to be secret, fully launched, or absent
from other Discord channels. Original client bundles can be compared in
`captures/20261116-230625/assets/` and
`captures/20261212-202732/assets/`, with hashes verified by the capture
manifests. For a reproducible comparison without local captures, inspect
`private-client/assets/` in Git revision `0a3b003` (November snapshot) against
revision `1751206` (December snapshot); both preserve the original bundle
bytes. Evidence below comes from code paths and the public site, not guesses
based on visible UI alone.

## New replay comparison lab

**Public route:** [putt.day/lab/compare](https://putt.day/lab/compare)

- The December client's `index-DLtiV-XW.js` registers the new
  `/lab/compare` route, with an async component import of
  `lab.compare-DPyf1sqf.js`. The earlier entry bundle contains no such route.
- The new page accepts **two** share/replay URLs and describes comparing each
  stroke's aim, percentage power, length rolled, bounce count, portal and water
  outcomes. The page can show both rounds' paths on a map, and it handles
  differing courses and incomplete recordings explicitly.
- The HTTP route returns a page titled _Compare replays | putt.day_. The
  `/lab/` naming and lack of mention in the supplied announcements suggest
  a feature under active development, **not evidence of a stable release**.

## Per-hole forking permission

**Location:** `/submit` and the author's `/maker/{id}` page.

- The December `submit-8m1qFZtn.js` manages an `allowFork` setting and calls
  a server function with `{ id, editKey, allowFork }`. It includes the error
  handling text “Couldn’t change forking. Try again.”
- The December `Editor3D-K4V7jFFQ.js` renders the **Forks: on/off** toggle and
  explanatory title for other players' ability to fork a hole.
- The December `_site.maker._id-DgusiWDz.js` includes “allow forks” and
  “forks on ✓”, reflected in author controls.
- These UI/setting references are absent in the matching November 16 bundles.
  The supplied Dec 11 post announces editor improvements but not this switch.

## New editor / Classic selection and fallback

**Location:** `/submit`.

- December `submit-8m1qFZtn.js` tracks `classic`, `latest`, `remember`
  and `switch` choices, and offers an error recovery path with the message
  “Couldn’t load the new editor. Try again.”
- The newly split `editorChoice-DiR5ZXjL.js` checks for fine-pointer devices
  and desktop-width viewports, remembers the choice as
  `golf.editor.choice`, and can select the legacy interface.
- December also introduces `EditorV2-C0q0H1m4.js` and related editor-v2
  assets. The older snapshot's `submit-6S6zJyT8.js` lacks the chooser.
- The launch of a second, selectable editor is not separately named in the
  supplied Discord update posts. The Dec 11 editor changes may describe
  capabilities shared by one or both editors; that mapping requires further
  hands-on testing.

## Announced changes, not counted as discoveries

The Dec 11 announcement **does** disclose the 49 new scenery props,
shapes (box/sphere/cylinder/cone), water and lava hazard zones, side-color
painting, additional editor camera controls, free placement, and visual updates.
The original December validator at `sweep-DX6AasMU.js` recognizes these,
and `tests/december-geometry.test.js` checks that the Better Party catalog
path preserves the new schema fields.

## Release-history completeness

The supplied Discord transcript explicitly begins at the start of its
`#game-updates` channel on **June 21, 2026**; it does not establish a
complete record of development before that date or of unannounced incremental
deployments between messages. No first-party, comprehensive changelog was
identified in the captured application; its source modules are a more precise
record of implementation differences between these two dates. An absence from
the supplied messages should be phrased as **unannounced in those messages**,
not as proof that nobody was told elsewhere.
