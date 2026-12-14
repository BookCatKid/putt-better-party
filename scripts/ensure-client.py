#!/usr/bin/env python3
"""Retrieve only the exact pinned putt.day client assets, caching verified bytes.

The source repository ships a SHA-256 lock, never the original game client.
A verified cache is completely offline; missing files are requested from the
official public static origin and accepted only when every downloaded byte
matches the lock. Never fall back to a newer upstream build.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import os
import re
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Callable

ROOT = Path(__file__).resolve().parent.parent
LOCK = ROOT / "scripts/client-lock.json"
CACHE = ROOT / "private-client"


class PinnedClientError(Exception):
    """The exact reviewed client cannot be installed safely."""


def upstream_fetch(path: str) -> bytes:
    # Reuse the existing, reviewed downloader: HTTPS-only official origin,
    # explicit static-file allowlist, bounded retries and file-size limits.
    source = ROOT / "scripts/capture-client.py"
    spec = importlib.util.spec_from_file_location("client_capture", source)
    if spec is None or spec.loader is None:
        raise PinnedClientError("Unable to load the official asset downloader")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.fetch(path)


def pin_id(manifest_bytes: bytes) -> str:
    return hashlib.sha256(manifest_bytes).hexdigest()[:16]


def read_manifest(manifest_path: Path) -> dict[str, str]:
    try:
        values = json.loads(manifest_path.read_text())
    except (ValueError, OSError) as error:
        raise PinnedClientError(f"Unreadable pinned client manifest: {error}") from error
    if not isinstance(values, dict) or not values:
        raise PinnedClientError("The pinned client manifest is empty or invalid")

    # Validated rather than trusted: a lock entry cannot escape its cache, use
    # a foreign origin, reference private upstream APIs, or be a symlink target.
    from urllib.parse import unquote

    permitted = re.compile(
        r"^/(?:assets|models|sfx|sky)/[A-Za-z0-9_./-]+\.(?:js|css|wasm|glb|png|webp|jpg|jpeg|mp3|woff2?|svg|ico)$"
        r"|^/(?:favicon\.ico|logo192\.png)$"
    )
    for name, digest in values.items():
        if (
            not isinstance(name, str)
            or not permitted.fullmatch(name)
            or "." in Path(name).parts
            or ".." in Path(name).parts
            or unquote(name) != name
            or not isinstance(digest, str)
            or not re.fullmatch("[a-f0-9]{64}", digest)
        ):
            raise PinnedClientError(f"Invalid client lock entry: {name!r}")
    return values


def digest_file(file: Path) -> str:
    sha = hashlib.sha256()
    with file.open("rb") as input_file:
        for chunk in iter(lambda: input_file.read(1024 * 1024), b""):
            sha.update(chunk)
    return sha.hexdigest()


def cache_path(root: Path, name: str) -> Path:
    return root / name.removeprefix("/")


def ensure_snapshot(
    cache_root: Path,
    manifest: dict[str, str],
    *,
    fetcher: Callable[[str], bytes] = upstream_fetch,
    offline: bool = False,
) -> tuple[int, int]:
    """Verify the complete cache or atomically install exact missing originals.

    Existing bad bytes are *never* silently overwritten. Newly fetched files
    remain temporary until all fetches match the lock, so a 404 halfway through
    cannot leave a misleading half-installed version.
    """
    missing: list[str] = []
    cache_root.mkdir(parents=True, exist_ok=True)
    for name, expected in manifest.items():
        file = cache_path(cache_root, name)
        if file.is_symlink():
            raise PinnedClientError(f"Refusing a symlink in the client cache: {name}")
        if not file.exists():
            missing.append(name)
            continue
        if not file.is_file():
            raise PinnedClientError(f"Client cache path is not a file: {name}")
        actual = digest_file(file)
        if actual != expected:
            raise PinnedClientError(
                f"WRONG PINNED CLIENT: cached {name} has SHA-256 {actual}, "
                f"expected {expected}. Refusing to use or silently replace this version."
            )
    if not missing:
        return len(manifest), 0
    if offline:
        raise PinnedClientError(
            f"Pinned client cache incomplete: {len(missing)} missing file(s), "
            f"starting with {missing[0]}. Offline mode refuses any download."
        )

    print(
        f"Fetching {len(missing)} missing original assets from https://putt.day "
        "(verified against the fixed SHA-256 lock; one-time cache)...",
        flush=True,
    )
    with tempfile.TemporaryDirectory(prefix=".bp-client-fetch-", dir=cache_root) as temporary:
        staging = Path(temporary)

        def fetch_pinned(name: str) -> str:
            try:
                original = fetcher(name)
            except Exception as error:
                raise PinnedClientError(
                    f"Pinned upstream client unavailable at https://putt.day{name}: {error}. "
                    "The exact locked version is required; a newer version will NOT be substituted."
                ) from error
            actual = hashlib.sha256(original).hexdigest()
            if actual != manifest[name]:
                raise PinnedClientError(
                    f"WRONG UPSTREAM VERSION at https://putt.day{name}: "
                    f"SHA-256 {actual}, expected {manifest[name]}. "
                    "Refusing to patch an unreviewed client."
                )
            target = cache_path(staging, name)
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(original)
            return name

        with ThreadPoolExecutor(max_workers=4) as executor:
            pending = {executor.submit(fetch_pinned, name): name for name in missing}
            error: Exception | None = None
            for task in as_completed(pending):
                try:
                    task.result()
                except Exception as failure:
                    if error is None:
                        error = failure
                    for other in pending:
                        other.cancel()
            if error is not None:
                raise error

        # All missing bytes were verified before *any* cache path is committed.
        for name in missing:
            target = cache_path(cache_root, name)
            target.parent.mkdir(parents=True, exist_ok=True)
            if target.exists() or target.is_symlink():
                raise PinnedClientError(
                    f"Client cache changed during download: {name}; refusing to overwrite it"
                )
            os.replace(cache_path(staging, name), target)

    return len(manifest), len(missing)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--offline",
        action="store_true",
        help="Verify the cache but do not fetch missing original assets",
    )
    parser.add_argument(
        "--cache-dir",
        type=Path,
        default=CACHE,
        help="Local client cache; default is the Git-ignored private-client/ folder",
    )
    arguments = parser.parse_args()
    try:
        manifest_bytes = LOCK.read_bytes()
        manifest = read_manifest(LOCK)
        print(
            f"Pinned putt.day client lock {pin_id(manifest_bytes)} "
            f"({len(manifest)} original files)",
            flush=True,
        )
        verified, fetched = ensure_snapshot(
            arguments.cache_dir,
            manifest,
            offline=arguments.offline or os.environ.get("BP_CLIENT_OFFLINE") == "1",
        )
        print(
            f"Verified pinned client: {verified} SHA-256 hashes, "
            f"{fetched} new downloads, {verified - fetched} cached.",
            flush=True,
        )
        return 0
    except (PinnedClientError, OSError) as error:
        print(f"PINNED CLIENT ERROR: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
