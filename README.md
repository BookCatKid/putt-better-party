<p align="center">
  <img src="docs/logo.png" alt="Better Party" width="400">
</p>

<p align="center">
  An independent, self-hosted multiplayer party service for putt.day.
</p>

<p align="center">
  <a href="https://github.com/BookCatKid/putt-better-party/actions/workflows/ci.yml"><img src="https://github.com/BookCatKid/putt-better-party/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

## Live instance

A public instance runs at
**[putt-better-party.smrff.dev](https://putt-better-party.smrff.dev)** — open it,
create a party and share the invite code. It is one operator's deployment, not a
service with an uptime commitment; every section below is also how to run your
own.

## Features

- Play public community courses with friends using the original game engine.
- Build, reorder and save custom playlists without a nine-hole cap.
- Randomize courses without repeats, optionally excluding previously featured dailies.
- Configure round duration, elimination, teams, tournaments, course voting and room admission.
- Manage matches with host controls: extend time, skip, restart and end rounds.
- Review per-hole scorecards and final standings, with compact mobile standings.
- Share party replays, export results, and track completed matches.
- Rejoin with the same identity and recover room settings after service restarts.

## Screenshots

Captured from this service with the real prepared client, a real public catalog and
real players joined over the protocol. Re-capture them after an intentional UI
change with `bun run capture:screenshots` (see [development](docs/development.md)).

|                                                   |                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------- |
| ![Home screen](docs/screenshots/home.png)         | ![Party lobby](docs/screenshots/lobby.png)                          |
| Create or join a party                            | Host lobby with player and match settings                           |
| ![Playlist editor](docs/screenshots/playlist.png) | ![Mini Mountain multiplayer gameplay](docs/screenshots/in-game.png) |
| Curate community-hole playlists                   | Mini Mountain with the original game camera                         |

**On phones** — the lobby uses a compact bottom sheet with Courses, Players,
Rules and Settings sections. The playlist editor separates browsing from the
selected course list, and the in-game standings expand only when needed.

<p align="center">
  <img src="docs/screenshots/lobby-mobile.png" alt="Compact mobile party lobby" width="215">
  <img src="docs/screenshots/browse-mobile.png" alt="Mobile course browser" width="215">
  <img src="docs/screenshots/playlist-mobile.png" alt="Mobile selected playlist controls" width="215">
  <img src="docs/screenshots/in-game-mobile.png" alt="Mini Mountain gameplay on mobile with compact standings" width="215">
</p>

## Getting started

Install [Bun](https://bun.sh/), Python 3 and curl. From a clone of this repository:

```sh
bun install --frozen-lockfile
bun run hooks:install
bun run prepare:client
bun run start
```

Open [http://localhost:8789](http://localhost:8789), create a party and share its
invite code. Better Party is **multiplayer only**; for daily holes and single-player
golf, [play on the original putt.day site](https://putt.day/).

The public Git repository contains **no original putt.day client files**.
On the first setup, `prepare:client` downloads the exact SHA-256-pinned original
client version directly from putt.day, verifies every file, and caches it in the
Git-ignored `private-client/` directory. Subsequent preparations reuse the cache
without downloading again. A mismatched or unavailable pinned version is a hard
error, never an unreviewed upgrade. See [installation](docs/installation.md) and
[source distribution](docs/release.md) for details.

The [installation guide](docs/installation.md) covers exact versions, what each step does, the failure modes of client preparation, and how to verify a working install.

Real-device acceptance: [Safari on macOS + physical Echo Show Silk, plus
server restart recovery](docs/acceptance-2026-12-13.md). The report distinguishes
verified gameplay from iPhone Safari and December hazard scenarios that still
need an actual compatible device/course.

## Architecture

Better Party implements its own room authority, WebSocket transport and persistent settings while retaining the original physics and rendering engine. The client preparation process verifies every archived upstream asset hash and applies narrowly scoped compatibility changes to generated copies.

| Directory  | Purpose                                                |
| ---------- | ------------------------------------------------------ |
| `src/`     | HTTP service, room lifecycle, catalog and persistence  |
| `scripts/` | Client capture, verification and compatibility patches |
| `tests/`   | Unit and integration tests                             |
| `docs/`    | Architecture and development documentation             |

Read the [development guide](docs/development.md) for quality checks, testing and upstream updates, the [configuration reference](docs/configuration.md) for every setting, limit and default, and the [operations guide](docs/operations.md) for restart, backup, exposure and containers. See [CONTRIBUTING.md](CONTRIBUTING.md) before changing behaviour, [CHANGELOG.md](CHANGELOG.md) for what has changed between releases, and [docs/release.md](docs/release.md) for how a source-only release is built.

## Configuration

| Variable           | Default                    | Description                                          |
| ------------------ | -------------------------- | ---------------------------------------------------- |
| `PORT`             | `8789`                     | HTTP and WebSocket port                              |
| `BP_HOST`          | `127.0.0.1`                | Address the listener binds to                        |
| `BP_DB`            | `state/rooms.sqlite`       | SQLite room database                                 |
| `BP_PUBLIC_ORIGIN` | Local HTTP loopback origin | Exact public origin for a reverse-proxied deployment |
| `BP_EVENT_LOG`     | Unset (disabled)           | Private JSON-lines gameplay event log path           |

The service binds to loopback by default and answers `127.0.0.1` and `localhost` for its port, so either local spelling works in a browser. Setting `BP_PUBLIC_ORIGIN` to a bare origin such as `https://party.example.com` turns the service into a proxied deployment: that origin becomes the only one it answers, and a direct loopback request is refused, so the proxy cannot be bypassed. Forwarded headers are not trusted, because trusting them without a configured proxy lets a client choose its own address. Review deployment security before exposing it publicly. Room credentials are stored in the database; keep database backups private. For persistent gameplay logging, set `BP_EVENT_LOG` to a path under the private state directory. Logs rotate at 8 MiB with six archives and omit authentication credentials. Do not commit logs or runtime state.

## License

The independently authored parts of this project are licensed under the [GNU General Public License v3.0 or later](LICENSE). The original client fetched from putt.day into the local, Git-ignored `private-client/` cache, and the prepared `web/` derivative, are not licensed under this project's GPL. Neither is included in the public Git tree. [NOTICE](NOTICE) states the exact scope.

## Compatibility and limitations

Better Party is an independent multiplayer companion, not the place for official
daily or single-player golf. The original client remains the property of its
rights holders; this repository contains only a manifest and independently
authored compatibility patches, not original client bytes. Historical
unmodified upstream snapshots are preserved privately for binary comparison.

Room settings and sessions survive restarts; interrupted matches return to the lobby. Scoring penalties and tie-breaking are independent policies, and physics results are client-reported — [scoring, ranking and the final board](docs/scoring.md) separates what the original client proves from what this server decides. Reloading during a hole forfeits that hole rather than restoring it — the original engine's round state cannot be serialized deterministically, which [rejoining an active round](docs/round-rejoin.md) explains and justifies. Upstream changes can require a compatibility update. See [architecture and operation](docs/architecture.md) for details.
