"""Offline checks for lab data, binary models, reports and embedded assets."""

import base64
from io import BytesIO
import json
from pathlib import Path
import struct
from unittest import TestCase

from docx import Document
from PIL import Image
from modules.api import Studio
from modules.common import InputError, image_bytes

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"


class TestScience(TestCase):
    def test_table(self):
        elements = json.loads((ROOT / "web/labs/elements.json").read_text("utf8"))
        self.assertEqual([row[0] for row in elements], list(range(1, 119)))
        self.assertEqual(len(set(row[1] for row in elements)), 118)
        for z, symbol, name, mass, config, shells, *_ in elements:
            self.assertTrue(name and symbol and config)
            self.assertGreater(float(mass), 0)
            self.assertEqual(sum(shells), z)
            for level, count in enumerate(shells, 1):
                self.assertTrue(0 < count <= 2 * level**2)
        self.assertEqual(elements[78][5], [2, 8, 18, 32, 18, 1])

    def test_geometry(self):
        raw = (ASSETS / "body.bin").read_bytes()
        info = json.loads((ASSETS / "body.json").read_text("utf8"))
        self.assertEqual(set(e[0] for e in info), {"Bone", "Muscle", "Organ", "Blood"})
        self.assertTrue(
            {
                "Heart",
                "Brain",
                "Pulmonary veins",
                "Pulmonary arteries",
                "Aorta",
                "Left lung",
                "Right kidney",
            }.issubset({e[1] for e in info})
        )
        offset = 0
        for layer, label, color, n, k in info:
            self.assertGreater(n, 2)
            self.assertGreater(k, 0)
            offset += 6 * n
            self.assertLess(
                max(struct.unpack_from(f"<{3 * k}H", raw, offset)), n, label
            )
            offset += 6 * k
        self.assertEqual(offset, len(raw))

    def test_embedded_assets(self):
        names = "physics dna periodic cell math circuit anatomy molecule".split()
        for target in (
            "Science-Lab.html",
            "Sightline-Atlas.html",
            "assets/workspace.template",
        ):
            page = (ROOT / target).read_bytes()
            self.assertTrue(b"Virtual Science Laboratory" in page)
            for key in ["body", "body-index", "lab-sources"] + [
                "lab-" + name for name in names
            ]:
                self.assertEqual(
                    page.count(f'id="data-{key}"'.encode()), 1, (target, key)
                )
            self.assertNotIn(b"__BLOBS__", page)
            del page

    def test_worksheet_and_report(self):
        jpeg = image_bytes(Image.new("RGB", (120, 90), "midnightblue"), "JPEG")
        row = {
            "title": "Physics Simulator",
            "subtitle": "Pendulum",
            "setup": "Earth",
            "question": "How can you double the period?",
            "teacher": True,
            "answer": "Quadruple the length",
            "note": "My reading",
            "results": "2.52 s",
            "img": "data:image/jpeg;base64," + base64.b64encode(jpeg).decode("ascii"),
        }
        studio = Studio()
        for worksheet in (True, False):
            r = studio.run("lab-report", {"entries": [row], "worksheet": worksheet})
            doc = Document(BytesIO(base64.b64decode(r["b64"])))
            text = "\n".join(p.text for p in doc.paragraphs)
            self.assertIn(row["question"], text)
            self.assertEqual(len(doc.inline_shapes), int(not worksheet))
            for k in ("answer", "results", "note"):
                self.assertEqual(row[k] in text, not worksheet)

    def test_report_invalid_data(self):
        for items in (
            [],
            [{}] * 26,
            ["bad"],
            [{"title": "Test", "question": "Q", "img": "data:image/jpeg;base64,AA=="}],
        ):
            with self.assertRaises(InputError):
                Studio().run("lab-report", {"entries": items})
