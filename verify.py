"""Verify the freshly extracted release, without changing or executing its project files."""

import ast
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def digest(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def check():
    manifest = ROOT / "SHA256SUMS.json"
    if not manifest.is_file():
        print("No checksum list. Extract the full release first.")
        return 1
    hashes = json.loads(manifest.read_text("utf8"))
    errors = []
    for name, expected in hashes.items():
        p = ROOT / name
        if not p.is_file() or digest(p) != expected:
            errors.append(name)
    for p in [*sorted(ROOT.glob("*.py")), *sorted((ROOT / "modules").glob("*.py"))]:
        try:
            ast.parse(p.read_text("utf8"))
        except (OSError, SyntaxError, UnicodeError):
            errors.append(str(p))
    if errors:
        print("Missing or modified files:", *errors[:20], sep="\n")
        print(
            "If the changes are unexpected, extract the original archive again into a new folder."
        )
        return 1
    print("Verified", len(hashes), "files. All SHA-256 checks match.")
    return 0


if __name__ == "__main__":
    sys.exit(check())
