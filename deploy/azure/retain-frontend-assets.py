import os
import re
import sys
from pathlib import Path


release_root, candidate_root, destination, *previous_releases = map(Path, sys.argv[1:])
asset_name = re.compile(r"[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.[A-Za-z0-9]+")
if destination.parent != release_root or destination.resolve() != destination:
    raise SystemExit("Unexpected frontend release directory")

assets = destination / "assets"
if not assets.is_dir() or assets.is_symlink():
    raise SystemExit("Invalid destination assets")

retained = 0
for previous in dict.fromkeys(previous_releases):
    if previous == destination or previous.parent != release_root or previous.resolve() != previous:
        raise SystemExit("Unexpected previous frontend release directory")
    deployed = previous / "assets"
    if not deployed.is_dir() or deployed.is_symlink():
        raise SystemExit("Invalid previous frontend assets")

    # Packaged assets omit copies inherited from an earlier activation, keeping retention bounded.
    original = candidate_root / previous.name / "dist" / "assets"
    filenames = original if original.is_dir() else deployed
    for entry in sorted(filenames.iterdir()):
        if not asset_name.fullmatch(entry.name):
            continue
        source = deployed / entry.name
        if not source.is_file() or source.is_symlink():
            raise SystemExit(f"Previous hashed asset is missing: {entry.name}")
        target = assets / entry.name
        if os.path.lexists(target):
            if not target.is_file() or target.is_symlink() or target.read_bytes() != source.read_bytes():
                raise SystemExit(f"Hashed frontend asset collision: {entry.name}")
            continue
        os.link(source, target, follow_symlinks=False)
        retained += 1

# A deterministic archive can give two index files the same mtime and size.
# Nginx needs a different validator when the HTML contents change.
os.utime(destination / "index.html", None)
print(f"Retained {retained} previous hashed assets and renewed the HTML validator")
