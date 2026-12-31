"""Offline checks for the Cosmos story, star layer and releases."""

import base64
import gzip
import json
import math
import re
import struct
from pathlib import Path
from unittest import TestCase

BASE = Path(__file__).resolve().parents[1]
ASSETS = BASE / "assets"


class TestCosmos(TestCase):
    def test_catalogue(self):
        raw = (ASSETS / "hyg.bin").read_bytes()
        labels = json.loads((ASSETS / "names.json").read_text("utf8"))
        self.assertEqual(len(labels), 461)
        self.assertEqual(len(raw), 109401 * 11)
        ids = set()
        for j in range(0, len(raw), 11):
            coords = struct.unpack_from("<eee", raw, j)
            self.assertTrue(all(map(math.isfinite, coords)))
            ids.add(int.from_bytes(raw[j + 8 : j + 11], "little"))
        self.assertEqual(len(ids), 109401)
        for name, ly in [
            ("Sun", 0),
            ("Proxima Centauri", 4.23),
            ("Sirius", 8.6),
            ("Vega", 25),
        ]:
            row = next(r for r in labels if r[1] == name)
            self.assertAlmostEqual(math.hypot(*row[-3:]), ly, delta=0.06)
            self.assertAlmostEqual(
                math.hypot(*struct.unpack_from("<eee", raw, row[0] * 11)),
                ly,
                delta=0.06,
            )

    def test_timeline(self):
        scenes = json.loads((BASE / "web/tour.json").read_text("utf8"))
        self.assertEqual(len(scenes), 14)
        last = 0
        for c in scenes:
            self.assertEqual(last, c["start"])
            for start, end, en, ur in c["lines"]:
                self.assertTrue(last <= start < end <= c["end"])
                self.assertTrue(en and ur and en != ur)
                last = end
            last = c["end"]
        self.assertTrue(230 < last < 231)
        self.assertIn("Urdu", scenes[4]["lines"][1][2])
        self.assertIn("Oort", scenes[5]["tag"])

    def test_offline_pages(self):
        for page in [
            BASE / "Sightline-Atlas.html",
            BASE / "Beyond-the-Sun.html",
            ASSETS / "workspace.template",
        ]:
            with self.subTest(page=page.name):
                text = page.read_text("utf8")
                self.assertNotIn("__BUNDLE__", text)
                self.assertNotIn("__BLOBS__", text)
                self.assertIn("Beyond the Sun", text)
                for key, path in [
                    ("hyg", "hyg.bin"),
                    ("names", "names.json"),
                    ("beyond", "beyond.mp3"),
                    ("spiral", "spiral.webp"),
                ]:
                    node = re.search(
                        r'id="data-' + key + r'" ([^>]*)>([^<]+)</script>', text
                    )
                    self.assertIsNotNone(node)
                    payload = base64.b64decode(node[2], validate=True)
                    if "data-zip" in node[1]:
                        payload = gzip.decompress(payload)
                    self.assertEqual(payload, (ASSETS / path).read_bytes())
                for j in range(-1, 14):
                    self.assertIn(f'id="data-cc{j}"', text)
                self.assertEqual(
                    text.count("__LOCAL_TOKEN__"),
                    1 if page.name == "workspace.template" else 0,
                )
        self.assertIn("--cosmos", (BASE / "START_COSMOS.bat").read_text())
