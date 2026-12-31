import base64
import json
import os
import threading
from io import BytesIO
from unittest import TestCase
from unittest.mock import patch
from urllib import error, request
from zipfile import ZipFile

import pymupdf as pdf
from docx import Document
from openpyxl import load_workbook
from PIL import Image
from pptx import Presentation

from app import LocalServer
from modules import creative_tools
from modules.api import Studio
from modules.common import BASE, InputError, Upload, upload_list
from modules.equation_solver import calculate
from modules.pdf_tools import GROUPS, page_indices, process
from modules.sign_recognition import HoldGate

source = (BASE / "samples/Physics.pdf").read_bytes()
sample = Upload("study.pdf", source)
pets = Upload("pets.jpg", (BASE / "samples/pets.jpg").read_bytes())
demo = """Force is the product of mass and acceleration.
Velocity is displacement divided by time.
Momentum is the product of mass and velocity.
Friction opposes relative motion between surfaces.
Force: F = m * a
Momentum: p = m * v"""


def raw(r):
    return base64.b64decode(r["b64"], validate=True)


def packed(f=sample):
    return {"name": f.name, "b64": base64.b64encode(f.data).decode()}


def convert(action, inputs=None, **settings):
    return process(action, inputs or [sample], settings)


def content(buf):
    with pdf.open(stream=buf) as d:
        return [p.get_text() for p in d]


original = content(source)


class HubTests(TestCase):
    def test_groups(self):
        self.assertEqual(list(map(len, GROUPS.values())), [9, 3, 7, 2])
        self.assertEqual(len(set(sum(GROUPS.values(), []))), 21)

    def test_summary_search_extract(self):
        self.assertIn("energy", convert("summary", pages="2")["keywords"])
        self.assertEqual(
            convert("ask", question="What is friction?")["passages"][0]["page"], 3
        )
        self.assertFalse(convert("ask", question="zoology")["passages"])
        self.assertIn("Momentum", convert("extract", pages="1")["pages"][0]["text"])

    def test_office(self):
        doc = raw(convert("pdf_word"))
        self.assertIn(
            "Momentum", " ".join(p.text for p in Document(BytesIO(doc)).paragraphs)
        )
        image_doc = raw(convert("pdf_word", wordMode="visual", pages="1"))
        self.assertTrue(Document(BytesIO(image_doc)).inline_shapes)
        self.assertIn(
            "Momentum",
            " ".join(content(raw(convert("word_pdf", [Upload("text.docx", doc)])))),
        )
        wb = load_workbook(BytesIO(raw(convert("excel"))))
        self.assertEqual(wb.sheetnames, ["Page 1", "Page 2", "Page 3"])
        self.assertIn("Force", wb["Page 3"]["B1"].value)
        slides = Presentation(BytesIO(raw(convert("ppt")))).slides
        self.assertEqual(len(slides), 3)
        self.assertIn("Force", slides[0].notes_slide.notes_text_frame.text)

    def test_images(self):
        for fmt in ("jpg", "png"):
            with Image.open(BytesIO(raw(convert(fmt, pages="1", dpi=86)))) as im:
                im.verify()
            with ZipFile(BytesIO(raw(convert(fmt, dpi=86)))) as z:
                self.assertIsNone(z.testzip())
                self.assertEqual(len(z.infolist()), 3)
        out = raw(convert("image_pdf", [pets, pets], layout="fit"))
        self.assertEqual(len(content(out)), 2)

    def test_ocr_scan(self):
        scan = Upload("scan.png", raw(convert("png", pages="1", dpi=135)))
        scanned = Upload("scan.pdf", raw(convert("image_pdf", [scan])))
        self.assertRaises(InputError, convert, "extract", [scanned])
        for lang in ("eng", "eng+urd"):
            pages = convert("ocr", [scanned], lang=lang, dpi=155)["pages"]
            self.assertIn("force", pages[0]["text"].lower())

    def test_page_management(self):
        self.assertEqual(content(raw(convert("merge", [sample, sample]))), original * 2)
        self.assertEqual(
            content(raw(convert("split", pages="3,1"))), [original[2], original[0]]
        )
        with ZipFile(BytesIO(raw(convert("split", splitMode="each")))) as z:
            self.assertIsNone(z.testzip())
            for i, path in enumerate(z.namelist()):
                self.assertEqual(content(z.read(path)), [original[i]])
        for profile in ("balanced", "small", "lossless"):
            b = raw(convert("compress", profile=profile))
            self.assertLessEqual(len(b), len(source))
            self.assertEqual(content(b), original)
        self.assertEqual(content(raw(convert("delete", pages="2"))), original[::2])
        self.assertEqual(
            content(raw(convert("rearrange", pages="3-1"))), original[::-1]
        )
        with pdf.open(stream=raw(convert("rotate", rotation=90, pages="1"))) as doc:
            self.assertEqual([p.rotation for p in doc], [90, 0, 0])
        self.assertIn("Review", content(raw(convert("watermark", mark="Review")))[0])
        self.assertIn("1234", content(raw(convert("numbers", start=1234)))[0])

    def test_protection_roundtrip(self):
        for pw in ("course-test-933", "test pw (2382)"):
            data = raw(convert("protect", newPassword=pw, confirm=pw))
            locked = Upload("locked.pdf", data)
            with pdf.open(stream=data) as doc:
                self.assertTrue(doc.needs_pass)
                self.assertFalse(doc.authenticate("invalid"))
                self.assertTrue(doc.authenticate(pw))
                self.assertEqual([p.get_text() for p in doc], original)
            self.assertRaises(InputError, convert, "unlock", [locked], password="wrong")
            self.assertEqual(
                content(raw(convert("unlock", [locked], password=pw))), original
            )
        self.assertRaises(InputError, convert, "unlock")
        self.assertRaises(InputError, convert, "protect", newPassword="a", confirm="a")
        self.assertEqual(source, (BASE / "samples/Physics.pdf").read_bytes())

    def test_validation(self):
        for bad in ("1-5", "3,3", "0", "-1", "a", "1-", ",2"):
            self.assertRaises(InputError, page_indices, bad, 3)
        for bad in (
            Upload("../test.pdf", source),
            Upload("book.pdf", source[:500]),
            Upload("file.pdf", pets.data),
        ):
            self.assertRaises(InputError, convert, "extract", [bad])
        self.assertRaises(
            InputError, convert, "image_pdf", [Upload("photo.jpg", b"bad data")]
        )
        self.assertRaises(
            InputError, convert, "word_pdf", [Upload("doc.docx", b"not a zip")]
        )
        self.assertRaises(InputError, convert, "delete", pages="1-3")
        self.assertRaises(InputError, convert, "rearrange", pages="3,1")
        self.assertRaises(InputError, convert, "merge")
        self.assertRaises(
            InputError, upload_list, {"files": [{"name": "x", "b64": "!!"}]}
        )


class CoreTests(TestCase):
    def test_vision(self):
        service = Studio()
        try:
            self.assertEqual(
                service.frame(pets.data, "objects", 0.38)["counts"],
                {"dog": 2, "cat": 2},
            )
            for name, label in [
                ("thumb_up", "Thumb_Up"),
                ("fist", "Closed_Fist"),
                ("victory", "Victory"),
                ("pointing", "Pointing_Up"),
                ("palm", "Open_Palm"),
            ]:
                r = service.frame(
                    (BASE / "samples" / f"{name}.jpg").read_bytes(), "sign", 0.48
                )
                self.assertEqual(r["label"], label)
                self.assertEqual(len(r["points"]), 21)
                if name == "victory":
                    self.assertEqual(r["digit"], "2")
        finally:
            service.close()

    def test_gate(self):
        gate = HoldGate()
        self.assertEqual(
            [
                gate.feed(label, t)
                for label, t in [
                    ("a", 0),
                    ("a", 0.5),
                    ("a", 1),
                    ("", 1.2),
                    ("", 1.5),
                    ("a", 1.7),
                    ("a", 2.2),
                ]
            ],
            ["", "a", "", "", "", "", "a"],
        )

    def test_study(self):
        s = Studio()
        self.assertTrue(s.run("map", dict(text=demo))["branches"])
        quiz = s.run("quiz", dict(text=demo))["items"]
        for item in quiz:
            self.assertIn(item["answer"], item["choices"])
            self.assertEqual(len(set(item["choices"])), 4)
        out = s.run("study", dict(text=demo))
        self.assertEqual(len(out["formulas"]), 2)
        self.assertGreater(len(out["cards"]), 2)
        self.assertRaises(InputError, s.run, "quiz", {"text": " "})

    def test_provider_contracts_offline(self):
        p = {
            "messages": [{"role": "user", "content": "Test"}],
            "provider": "openai",
            "prompt": "test",
        }
        self.assertRaises(InputError, creative_tools.chat, p)
        p["consent"] = True
        with patch.dict(os.environ, {"OPENAI_API_KEY": ""}):
            self.assertRaises(InputError, creative_tools.image, p)
        with patch.object(
            creative_tools,
            "call",
            return_value={
                "output": [{"content": [{"type": "output_text", "text": "ok"}]}]
            },
        ):
            self.assertEqual(creative_tools.chat(p)["text"], "ok")
        with patch.object(
            creative_tools, "call", return_value={"message": {"content": "ok"}}
        ):
            self.assertEqual(
                creative_tools.chat(dict(p, provider="ollama"))["text"], "ok"
            )
        encoded = packed(pets)["b64"]
        with patch.object(
            creative_tools,
            "call",
            return_value={"data": [{"b64_json": encoded}], "images": [encoded]},
        ):
            for name in ["openai", "diffusion"]:
                self.assertTrue(
                    raw(creative_tools.image(dict(p, provider=name))).startswith(
                        b"\x89PNG"
                    )
                )

    def test_local_service(self):
        with LocalServer() as s:
            t = threading.Thread(target=s.serve_forever, daemon=True)
            t.start()
            try:
                url = "http://" + s.host
                with request.urlopen(url) as r:
                    self.assertIn(s.token.encode(), r.read())

                def call(name, data, token):
                    req = request.Request(
                        url + "/api/" + name,
                        data=json.dumps(data).encode(),
                        headers={"Origin": url, "X-Sightline": token},
                    )
                    with request.urlopen(req, timeout=18) as r:
                        return json.load(r)

                with self.assertRaises(error.HTTPError) as e:
                    call("quiz", {}, "wrong")
                self.assertEqual(e.exception.code, 403)
                self.assertEqual(
                    call("solve", dict(expr="2x+5=11"), s.token)["answer"], "x = 3"
                )
                self.assertTrue(call("quiz", dict(text=demo), s.token)["items"])
                self.assertEqual(
                    len(
                        call("pdf", dict(op="extract", files=[packed()]), s.token)[
                            "pages"
                        ]
                    ),
                    3,
                )
                with self.assertRaises(error.HTTPError) as e:
                    call("pdf", dict(op="split", files=[]), s.token)
                self.assertEqual(e.exception.code, 400)
            finally:
                s.shutdown()
                t.join()


class MathTests(TestCase):
    def test_algebra_calculus(self):
        cases = [
            ("solve", "3(x-2)=9", "5"),
            ("solve", "x^2-5x+6=0", "2, 3"),
            ("solve", "x^3-6x^2+11x-6=0", "1, 2, 3"),
            ("solve", "x^2+1=0", "varnothing"),
            ("solve", "sqrt(x+4)=x-2", "5"),
            ("solve", "(x+2)/(x-1)=3", "frac{5}{2}"),
            ("solve", "2^x=16", "4"),
            ("solve", "sin(x)=1/2", "pi"),
            ("solve", "log(x)=2", "e^{2}"),
            ("system", "2x+y=5;x-y=1", "2"),
            ("system", "x^2+y^2=25;x-y=1", "-3"),
            ("derivative", "sin(x^2)", "cos"),
            ("integral", "x*exp(x)", "C"),
            ("limit", "sin(x)/x", "1"),
            ("numeric", "cos(x)=x", "0.739085"),
            ("factor", "x^2-9", "3"),
            ("simplify", "(x^2-1)/(x-1)", "x + 1"),
            ("ode", "y''-3y'+2y=0", "C_{2}"),
            ("ode", "y'+2y=6", "C_{1}"),
        ]
        for mode, expr, part in cases:
            with self.subTest(expr=expr):
                v = calculate(dict(mode=mode, expr=expr))
                self.assertIn(part, v.get("answer", ""), v)
                self.assertGreaterEqual(len(v["steps"]), 2)
        self.assertEqual(
            calculate(dict(mode="integral", expr="3x^2", lower="0", upper="2"))[
                "answer"
            ],
            "8",
        )
        self.assertIn("i", calculate(dict(expr="x^2+1=0", domain="complex"))["answer"])

    def test_invalid_math(self):
        for expression in (
            "",
            "1/0",
            "foo.bar",
            '__import__("os")',
            "x=1=0",
            "x^999999",
            "[1,2]",
            "x+?",
            "sqrt(",
        ):
            self.assertIn("error", calculate(dict(expr=expression)))
