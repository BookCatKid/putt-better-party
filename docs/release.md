# Releases and source distribution

Better Party's current service version is **1.1.0**, with the first Git tag
`v1.1.0`. There was an earlier `1.0.0` development baseline in the
changelog, **but no historical `v1.0.0` tag**. The service version is distinct
from the WebSocket protocol and saved-room checkpoint format.

The original putt.day client is **not** covered by Better Party's
GPL-3.0-or-later license. Its JavaScript, models, sounds and other files
remain tracked in this public repository pending a decision about permission.
The source archives described here are deliberately **source only**.

## Two different archives (do not confuse them)

| Archive                                             | Contains original client?                                 | Purpose                                                        |
| --------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------- |
| Public GitHub-generated source ZIP/tarball          | **No** from v1.1.0: `.gitattributes` uses `export-ignore` | Read/review Better Party's authored source                     |
| Verified `release:archive` tar.gz                   | **No**; independently checks path and locked asset names  | Explicit versioned source artifact                             |
| Trusted deployment tar stream (`deploy-archive.py`) | **Yes**; all reviewed original Git objects                | Deploy to an operator's authorized host, **never publish**     |
| Full Git clone, including history                   | **Yes**, including copies committed before v1.1.0         | Existing repository checkout; not made safe by `export-ignore` |

**Archive exclusions do not solve the legal question.** Public clones,
historical Git objects and a server hosting a modified client remain separate
distribution and hosting questions. Get the upstream author's permission before
treating a self-hosted public release as independently licensed.

The public source archive is **not installable by itself**. Client preparation
requires the exact archived upstream originals corresponding to
`scripts/client-lock.json`. The source release intentionally omits them and
must fail `bun run prepare:client` when unpacked alone. Do not automatically
switch to a newer upstream build: that would bypass the reviewed hashes,
original binary analysis and patch-compatibility checks.

## Verify or build a source release

All commands operate on **committed** Git objects, not speculative working-tree
version metadata. After committing the version bump and changelog:

```sh
bun run release:check --tag v1.1.0
bun run release:archive --output dist/putt-better-party-1.1.0.tar.gz --tag v1.1.0
python3 scripts/release.py verify dist/putt-better-party-1.1.0.tar.gz
```

The verifier rejects any member inside `private-client/` or `web/`, **or**
a relocated file whose basename is in the 352-file SHA-256 client lock.
The script compares `HEAD:package.json` with `HEAD:CHANGELOG.md` and refuses
uncommitted release-defining changes, a mismatched tag or an older released
heading above the current version.

For GitHub's automatically generated archives, the `.gitattributes` entries
`private-client/ export-ignore` and `web/ export-ignore` perform the same
top-level omission. The release tests verify that plain `git archive HEAD`
excludes them. GitHub tag archives should be inspected separately after the
tag is pushed. The attribute has **no effect** on `git clone`, and historical
tags/revisions can still produce archives containing the old original files.

## Deploying a verified full checkout

The Oracle production deployment needs both the independently authored server
and the **exact pinned original client**. Before v1.1.0 it used
`git archive HEAD`; that now correctly omits the client and is **not** a
deployment artifact. Instead, an operator in possession of the full authorized
checkout may stream every committed Git blob:

```sh
sha=$(git rev-parse origin/main)
set -o pipefail
python3 scripts/deploy-archive.py "$sha" |
  ssh oracle "python3 /home/ubuntu/better-party-deploy/deploy.py - $sha"
```

The new tool uses Git's object database, not files in the working tree.
Unlike the source archive, it includes **all 352 locked originals**, and the
host-side deployer still checks their SHA-256 hashes when preparing the client.
The stream is meant only for the user's authorized server. It is never uploaded
as a GitHub artifact or release attachment.

The host deployer backs up SQLite, prepares into a new release path, tests
health, and can roll back the previous symlink. Do not use the source-only
`release:archive` output in this production deployment.

## Tags, CI and GitHub Releases

After passing the repo's `bun run check` and the relevant browser acceptance
checks, tag the reviewed commit:

```sh
git tag v1.1.0
git push origin main v1.1.0
```

`.github/workflows/release.yml` runs the metadata, hash, reproducibility and
source-only checks on the tag and uploads only the verified source tarball as
a **workflow artifact**, never the unlicensed client. It does not automatically
publish a GitHub Release. A draft release can attach that same safe source-only
artifact, clearly marked **not independently installable**. Publication of a
runnable modified client remains contingent on upstream permission.

On a manual workflow dispatch, no tag has been selected, so the workflow uses
the committed package version without pretending `main` is a version tag.

## Versioning guarantees and limitations

- Service version: `package.json` (also reported by `/health`).
- Protocol version: `2`, changes only for incompatible wire frames.
- Checkpoint schema version: `1`, changes only when stored-room structure
  becomes incompatible.
- The original client stays pinned. Pushing a new service release never
  silently downloads updated upstream code.
- Source archive byte identity is verified for a fixed commit and Git build.
  The prepared 3D client is generated from the pinned originals separately.

See [installation](installation.md) for prerequisites and asset licensing,
[upgrading](upgrading.md) for rollback, and
[real-device acceptance](acceptance-2026-12-13.md) for observed browser and
course compatibility.
