#!/usr/bin/env python3
"""Stream a full pinned Git revision to a trusted deployment without disk staging.

Public GitHub source archives deliberately export-ignore the original game client.
The authorized production host still needs the original reviewed bytes. This
script reads *committed Git objects* rather than the working tree and streams a
full tar to stdout, including the asset lock's 352 original files. It is a
deployment mechanism, not a source release. Never publish its output.
"""

from __future__ import annotations

import argparse
import io
import subprocess
import sys
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def git_bytes(*args: str) -> bytes:
    result = subprocess.run(
        ["git", "-C", str(ROOT), *args],
        capture_output=True,
        check=False,
    )
    if result.returncode:
        raise RuntimeError(
            f"git {args[0]} failed: {result.stderr.decode('utf-8', 'replace').strip()}"
        )
    return result.stdout


def stream_archive(ref: str) -> None:
    revision = git_bytes("rev-parse", "--verify", f"{ref}^{{commit}}").decode().strip()
    entries = git_bytes("ls-tree", "-r", "-z", "--full-tree", revision).split(b"\0")
    with tarfile.open(fileobj=sys.stdout.buffer, mode="w|", format=tarfile.PAX_FORMAT) as tar:
        for entry in entries:
            if not entry:
                continue
            metadata, name = entry.split(b"\t", 1)
            mode, object_type, object_id = metadata.decode().split()
            if object_type != "blob":
                raise RuntimeError(f"Unexpected Git object type: {object_type}")
            path = name.decode("utf-8", "surrogateescape")
            contents = git_bytes("cat-file", "blob", object_id)
            info = tarfile.TarInfo(path)
            info.mtime = 0
            info.uid = info.gid = 0
            if mode == "120000":
                info.type = tarfile.SYMTYPE
                info.linkname = contents.decode("utf-8", "surrogateescape")
                info.mode = 0o777
                tar.addfile(info)
                continue
            info.mode = int(mode, 8) & 0o777
            info.size = len(contents)
            tar.addfile(info, io.BytesIO(contents))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("revision", nargs="?", default="HEAD")
    arguments = parser.parse_args()
    try:
        stream_archive(arguments.revision)
    except (OSError, RuntimeError, ValueError) as error:
        print(f"deployment archive failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
