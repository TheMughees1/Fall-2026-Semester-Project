"""Build the offline HYG 4.1 layer. See docs/Cosmos.md for source and CC BY-SA terms."""

from pathlib import Path
import csv
import hashlib
import json
import struct
import sys

SOURCE_HASH = "d9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd"
DEST = Path(__file__).resolve().parents[1] / "assets"
PARSEC = 3.26156


def galactic(row):
    # ICRS (approximately J2000) to Galactic Cartesian. Display -X, Z, Y.
    x, y, z = (float(row[k]) * PARSEC for k in "xyz")
    return [
        0.0548755604 * x + 0.8734370902 * y + 0.4838350155 * z,
        -0.8676661490 * x - 0.1980763734 * y + 0.4559837762 * z,
        0.4941094279 * x - 0.4448296300 * y + 0.7469822445 * z,
    ]


def pack(src):
    if hashlib.sha256(src.read_bytes()).hexdigest() != SOURCE_HASH:
        raise ValueError("Expected the HYG 4.1 CSV linked in docs/Cosmos.md")
    buf, names = bytearray(), []
    with src.open(encoding="utf8", newline="") as file:
        for row in csv.DictReader(file):
            if float(row["dist"]) >= 100000:
                continue  # HYG parallax sentinel
            idx = int(row["id"])
            pos = galactic(row) if idx else [0.0, 0.0, 0.0]
            bv = float(row["ci"]) if row["ci"] else None
            mag = float(row["mag"])
            ci = max(0, min(254, round(40 + 100 * bv))) if bv is not None else 255
            if row["proper"]:
                names.append(
                    [
                        len(buf) // 11,
                        "Sun" if not idx else row["proper"],
                        row["con"],
                        row["spect"],
                        bv,
                        mag,
                        row["hip"],
                        *[round(k, 6) for k in pos],
                    ]
                )
            buf.extend(
                struct.pack("<eeeBB", *pos, ci, max(0, min(255, round(16 + mag * 10))))
            )
            buf.extend(idx.to_bytes(3, "little"))
    assert len(buf) == 109401 * 11 and len(names) == 461
    (DEST / "hyg.bin").write_bytes(buf)
    (DEST / "names.json").write_text(
        json.dumps(names, ensure_ascii=False), encoding="utf8"
    )
    print(len(buf) // 11, "entries,", len(names), "names")


if __name__ == "__main__":
    pack(Path(sys.argv[1]))
