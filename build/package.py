"""Build a portable installer payload without local settings."""
import sys
from pathlib import Path
import zipfile

root, output = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED, compresslevel=1, allowZip64=True) as archive:
    for p in sorted(root.rglob("*")):
        rel = p.relative_to(root)
        if (not p.is_file() or any(x in rel.parts for x in ("__pycache__", ".git", ".venv-yolo"))
            or rel.parts[:2] == ("build", "out") or p == output
            or p.name in ("local_credentials.json", ".env") or p.suffix in (".pyc", ".log")):
            continue
        archive.write(p, "Sightline/" + rel.as_posix())
