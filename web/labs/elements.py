"""Convert the offline PubChem table into shell populations. Run with a CSV path."""

import csv
import json
import re
import sys
from pathlib import Path

rows = []
levels = {}
with Path(sys.argv[1]).open(encoding="utf-8-sig") as stream:
    for el in csv.DictReader(stream):
        z = int(el["AtomicNumber"])
        conf = el["ElectronConfiguration"]
        core = re.match(r"\[(\w+)\]", conf)
        shells = levels[core[1]][:] if core else [0] * 7
        for n, sub, count in re.findall(r"(\d)([spdf])(\d+)", conf):
            assert int(count) <= dict(s=2, p=6, d=10, f=14)[sub]
            shells[int(n) - 1] += int(count)
        assert sum(shells) == z, el
        levels[el["Symbol"]] = shells
        rows.append(
            [
                z,
                el["Symbol"],
                el["Name"],
                el["AtomicWeight"],
                conf,
                [s for s in shells if s],
                el["GroupBlock"],
                el["StandardState"],
                el["Electronegativity"],
                el["IonizationEnergy"],
                el["MeltingPoint"],
                el["BoilingPoint"],
                el["OxidationStates"],
                el["YearDiscovered"],
            ]
        )
assert len(rows) == 118
Path(__file__).with_name("elements.json").write_text(
    json.dumps(rows, indent=1), encoding="utf-8"
)
