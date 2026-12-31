"""Regression checks for the integrated document studio and scanned Word exports."""

from pathlib import Path
from unittest import TestCase
from io import BytesIO
import zipfile
import base64
from docx import Document
from modules.common import InputError, Upload
from modules.conversions import ocr_word
from modules.pdf_tools import process

root = Path(__file__).resolve().parents[1]


class TestDocumentStudio(TestCase):
    def test_scan_word(self):
        sample = Upload("notes.pdf", (root / "samples" / "Physics.pdf").read_bytes())
        out = process(
            "pdf_word", [sample], dict(wordMode="ocr", pages="1", lang="eng", dpi=170)
        )
        data = base64.b64decode(out["b64"])
        with zipfile.ZipFile(BytesIO(data)) as z:
            self.assertIsNone(z.testzip())
        doc = Document(BytesIO(data))
        self.assertIn("motion", " ".join(p.text for p in doc.paragraphs).lower())
        self.assertEqual(len(doc.inline_shapes), 0)
        with self.assertRaises(InputError):
            process(
                "pdf_word", [sample], dict(wordMode="ocr", pages="1", lang="invalid")
            )

    def test_right_to_left(self):
        data = ocr_word([{"text": "Science"}, {"text": "سلام دنیا"}])
        p = Document(BytesIO(data)).paragraphs[1]
        self.assertTrue(p.paragraph_format.page_break_before)
        self.assertTrue(p.runs[0].font.rtl)
        self.assertIn("سلام", p.text)

    def test_studio_integrated(self):
        for file in (
            root / "Sightline-Atlas.html",
            root / "assets" / "workspace.template",
        ):
            html = file.read_bytes()
            for key in (
                b"Document scanner",
                b"Quality enhancer",
                b"PDF editor",
                b"Compare PDFs",
                b"Edit line",
                b"Word with OCR",
                b"https://wa.me/923087726692",
                b"mailto:muzamlsajjad995@gmail.com",
            ):
                self.assertTrue(key in html, repr(key))
            for key in ["portable", "mu_js", "mu_wasm"]:
                self.assertEqual(html.count(f'id="data-{key}"'.encode()), 1)
            del html
