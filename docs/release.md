# Releases and client distribution

Better Party's authored server, multiplayer transport, patch scripts, tests,
documentation, and tooling are GPL-3.0-or-later. The original putt.day client
and its assets are **not licensed by this project**.

**The public repository contains no original client files.** Historical
unmodified snapshots are kept in a separate private maintainer archive for
binary comparisons and upgrades. The public Git history was rewritten when the
originals were removed; existing checkouts based on pre-1.2.0 history should be
recloned.

## Source-only Git repository and release

GitHub-generated ZIP/tar archives, Git clones, and Better Party's own
`release:archive` contain only the authored source, hashed lock manifest and
patching tools. The 352 original asset bytes are absent.

This **source** can install Better Party because the setup tool retrieves the
specific reviewed original client directly from putt.day, verifies every SHA-256
digest and caches the bytes locally. It cannot be run without first obtaining
and verifying those original bytes.

The source-only release verifier checks two independent exclusions: no files
under `private-client/` or `web/`, and no copies of any original whose filename
appears in the pinned manifest, even if relocated elsewhere in the archive.

## Exact version pin and local cache

```sh
bun run prepare:client
```

The installer first checks `scripts/client-lock.json`, which pins an exact
SHA-256 hash for **every original JS module, model, sound, texture, style and
other asset**. Its identity is reported as `upstreamPin` in `web/build.json`
and the service's `/health` response.

- A matching file under the Git-ignored `private-client/` cache is reused
  without any network request.
- A missing file is requested only from the exact original URL at
  `https://putt.day`, never from a silently substituted latest build.
- All missing bytes are verified in temporary files **before anything is
  installed** into the cache. A changed hash, 404 or incomplete upstream
  snapshot fails the preparation with an explicit diagnostic.
- Once the complete pinned cache has been verified, future preparations work
  entirely offline. For mandatory offline operation:

```sh
BP_CLIENT_OFFLINE=1 bun run prepare:client
```

When the upstream removes an old asset or changes a file's bytes without
changing its URL, no fallback is safe: retrieve the **exact** original from an
authorized archive or explicitly review and update the manifest and binary
patch anchors. An update needs a new snapshot, compatibility audit and tests.
An old cache can remain available while the public client moves forward.

## Creating a release

Version changes are read from **committed** Git objects, not uncommitted
working-tree edits. The service version lives in `package.json` and is
independent of the WebSocket protocol and room-checkpoint schema.

```sh
bun run release:check --tag v1.2.0
bun run release:archive --output dist/putt-better-party-1.2.0.tar.gz --tag v1.2.0
python3 scripts/release.py verify dist/putt-better-party-1.2.0.tar.gz
```

The archive is deterministic for a given Git commit and Git implementation.
Its SHA-256 and member list are verified rather than copied from the
documentation. Normal installs fetch from the official site **once**; the
source archive contains no upstream assets.

To publish the reviewed commit after validation:

```sh
git tag v1.2.0
git push origin main v1.2.0
```

The release workflow checks the version, reproduces the source-only archive,
and verifies that its unpacked contents cannot prepare the client **in
offline mode**. A normal online install is intentionally allowed to fetch a
matching pinned client. The workflow attaches only the authored source to
GitHub Actions; GitHub releases can attach the same safe source tarball.

## Deploying without archived client bytes in Git

The deployment tar stream is now the normal source archive; the previous
`deploy-archive.py`, which copied copyrighted originals from Git objects, is
obsolete. Each deployment host keeps a **persistent, Git-ignored pinned client
cache** outside the source release directories so that routine server upgrades
don't re-download all original files.

```sh
sha=$(git rev-parse origin/main)
set -o pipefail
git archive "$sha" |
  ssh oracle "python3 /home/ubuntu/better-party-deploy/deploy.py - $sha"
```

The deployment host connects the version's `private-client/` cache to the
persistent cache and runs `prepare-client.py`, which independently verifies
the exact pins before constructing `web/`. The resulting prepared client
is mounted into the non-root runtime container, alongside only the original
runtime modules the server needs. No original assets are baked into a public
Docker image or attached to a source release.

As with any self-hosted service that modifies and serves a third-party
client, permission to do so is distinct from the GPL license governing
Better Party's authored code. The project is **multiplayer only** and links
back to [putt.day](https://putt.day/) for daily and single-player play.

## Rollback and compatibility

- **Service version**: `package.json` (`/health.version`).
- **Original client version**: exact manifest hash (`/health.client.upstreamPin`).
- **Patcher build**: hash over authored patch inputs **and** the original
  manifest (`/health.client.clientBuild`).
- **Protocol version**: `2`, independent of service updates.
- **Checkpoint schema**: `1`; incompatible old checkpoints are refused rather
  than guessed at.

When rolling back to an older revision, retrieve its original lock and use
only cached or exactly verified copies of its upstream originals. The separate
private client archive preserves historical snapshots for such comparisons;
public source releases never copy them.

See [installation](installation.md), [upgrading](upgrading.md), and
[real-device acceptance](acceptance-2026-12-13.md).
