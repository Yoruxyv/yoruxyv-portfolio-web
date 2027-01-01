# Copyright (c) 2026 Hans Valerie (Yoruxyv)
# SPDX-License-Identifier: AGPL-3.0-only
# Original implementation only. See docs/licensing.md for exclusions.
"""Read a single evidence file without extracting archive paths to disk."""
import io
import sys
import zipfile

name, limit = sys.argv[1], int(sys.argv[2])
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read(limit + 1))) as archive:
    if archive.namelist() != [name] or archive.getinfo(name).file_size > limit:
        sys.exit("Unexpected evidence archive contents")
    with archive.open(name) as member:
        data = member.read(limit + 1)
        if not data or len(data) > limit or len(data) != archive.getinfo(name).file_size:
            sys.exit("Invalid evidence length")
        sys.stdout.buffer.write(data)
