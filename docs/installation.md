# Installation

The public Better Party repository contains **GPL-licensed multiplayer code and
patching tools only**. The original putt.day game client is not included in Git
or the downloadable source archive. Installation retrieves the exact pinned
original files from putt.day, checks every SHA-256 hash and caches them locally.

## Requirements

| Tool                   | Version             | Purpose                                                |
| ---------------------- | ------------------- | ------------------------------------------------------ |
| [Bun](https://bun.sh/) | 1.4.2 (tested)      | Run the server, TypeScript scripts and tests           |
| Python 3               | 3.9+                | Pin verification, downloading and preparing the client |
| curl                   | Current             | HTTPS-only downloads of missing original static assets |
| Node.js                | 22+                 | Development/pre-commit tooling only                    |
| ShellCheck / Ruff      | Pinned dev versions | Lint/check commands only                               |

Bun 1.4.2 is pinned in the container and GitHub CI. Node.js is not required to
run the service. The downloader uses only Python's standard library and curl,
with no third-party Python package dependencies. For a fully offline setup,
obtain a previously verified pinned client cache from an authorized source.

## Install

```sh
git clone https://github.com/BookCatKid/putt-better-party.git
cd putt-better-party
bun install --frozen-lockfile
bun run hooks:install              # optional for developers
bun run prepare:client             # fetch missing pinned files, verify, patch
bun run start
```

Open <http://localhost:8789> or <http://127.0.0.1:8789>.
The default server binds only to loopback; configuring LAN or public access is
an explicit deployment decision.

### Exact upstream version pin

`scripts/client-lock.json` lists an exact URL path and SHA-256 for each of
**352 original files** in the reviewed December 12 putt.day client snapshot.
The lock's SHA-256 fingerprint is **`6f1864d1e30fb811`**; it is also exposed as
`/health.client.upstreamPin` on a prepared service. The original entry
bundle is `/assets/index-DLtiV-XW.js` — the pinned filename and hash must
match rather than being selected from putt.day's current homepage.

`prepare:client` first invokes `scripts/ensure-client.py`:

1. Verify any files already present in the Git-ignored `private-client/`
   local cache. Matching SHA-256 bytes are reused **without network access**.
2. Download **only missing files** from their exact original URLs at
   `https://putt.day`, with bounded retries and strict size/path limits.
3. Verify all missing hashes **before** installing them into the cache. A wrong
   version, 404 or partial set fails explicitly; no newer build substitutes.
4. Recheck the full pinned snapshot and build a patched `web/` in a temporary
   directory. Atomically replace the old generated client only after it parses
   successfully. The original cached bytes are never modified by the patcher.

After a successful first preparation, rerunning `bun run prepare:client`
performs **zero downloads** when the lock is unchanged. For strict cache-only
operation:

```sh
BP_CLIENT_OFFLINE=1 bun run prepare:client
# or verify only, without patching:
python3 scripts/ensure-client.py --offline
# shortcut:
bun run client:verify
```

### When the exact upstream version is unavailable

A pinned build can disappear from the official server even though a newer
version exists. Treat this as a **hard compatibility failure**, not an occasion
to guess. The download identifies the missing URL or hash and refuses to
construct the client. If a file in the cache was modified, it likewise fails
instead of silently overwriting it.

The maintainer retains exact historical upstream snapshots privately for
binary comparisons. An authorized operator can restore the **same exact bytes**
to `private-client/`, rerun the SHA-256 verifier and continue offline.
Installing a new upstream build deliberately requires an updated snapshot lock,
reverse-engineering the changed modules and re-proving every patch anchor.
The updater does not automatically fetch or adopt the latest client.

### The versioned build

The original files are not published in the Git repository, Git history,
source archive or public Docker image. The generated `web/` remains local,
and its `build.json` records the patcher hash, manifest pin and asset count.
The server imports the original spec validator and the original public API
serializer from those local, verified files; a substituted version can break
both multiplayer gameplay and public catalog access.

If `web/` is absent or stale, run `bun run prepare:client` again before
starting the service. A source-only archive can now prepare successfully
**online** because it includes the downloader and checksum manifest, but not
the third-party original binaries themselves.

`NOTICE` documents what the GPL covers and excludes. Better Party is for
multiplayer sessions; visit <https://putt.day/> for the official daily holes
and single-player game.

### First run

`bun run start` creates `state/` on first use with mode `0700`, and writes
`state/rooms.sqlite` with mode `0600`. Room credentials live in that database, so
keep it private and keep it out of Git — `.gitignore` already covers `state/`,
`*.sqlite` and the write-ahead log.

## Verify the installation

```sh
curl -s http://127.0.0.1:8789/health
```

A healthy service answers with `"ok": true`. If you would rather check the page,
note that a `200` on `/` alone is not sufficient evidence: the client scripts are
transpiled on request, so fetch one of them too.

```sh
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8789/assets/bp-home.js
```

## Development checks

```sh
python3 -m pip install -r requirements-dev.txt   # pinned ruff
bun run format
bun run lint
bun run check
```

`bun run check` runs client preparation, formatting, linting (ESLint, Ruff,
ShellCheck), strict TypeScript checking and the unit tests. It is the same check
CI runs.

See the [development guide](development.md) for the integration and browser
suites, and the [operations guide](operations.md) for configuration, deployment,
backups and containers.
