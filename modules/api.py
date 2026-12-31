"""Routes decouple the Python modules from the presentation layer."""

import io
import threading
import time

from PIL import Image, ImageOps

from .common import InputError, bounded, require, safe_text, upload_list

document_lock = threading.Lock()


class Studio:
    def __init__(self):
        self.models = {}
        self.model_lock = threading.Lock()

    def close(self):
        with self.model_lock:
            for m in self.models.values():
                m.close()
            self.models.clear()

    def frame(self, data, op, cut, mirrored=False):
        import numpy as np

        require(len(data) <= 4000000 and 0 < len(data), "Invalid camera frame.")
        cutoff = float(cut)
        require(0.15 <= cutoff <= 0.95, "Invalid threshold.")
        with Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as f:
            require(
                min(f.size) >= 32 and max(f.size) <= 1536, "Use a smaller camera frame."
            )
            rgb = np.array(ImageOps.exif_transpose(f).convert("RGB"))
        with self.model_lock:
            if op not in self.models:
                if op == "sign":
                    from .sign_recognition import SignRecognizer

                    self.models[op] = SignRecognizer()
                elif op == "psl":
                    from .psl_adapter import PSLReader

                    self.models[op] = PSLReader()
                elif op == "yolo":
                    from .yolo_adapter import YoloReader

                    self.models[op] = YoloReader()
                elif op == "objects":
                    from .object_detection import ObjectDetector

                    self.models[op] = ObjectDetector()
                else:
                    raise InputError("Invalid camera tool.")
            start = time.monotonic()
            if op == "psl" and mirrored:
                rgb = np.ascontiguousarray(rgb[:, ::-1])
            out = self.models[op].predict(rgb, cutoff)
            if op == "psl" and mirrored:
                for hand in out.get("hands", []):
                    hand["points"] = [[1-p[0], *p[1:]] for p in hand["points"]]
                out["points"] = [[1-p[0], *p[1:]] for p in out.get("points", [])]
            out["ms"] = round((time.monotonic() - start) * 1000, 1)
            return out

    def run(self, action, payload):
        require(isinstance(payload, dict), "Invalid request.")
        if action == "lab-report":
            from .science_lab import make_document

            return make_document(payload)
        if action == "solve":
            from .math_runner import solve

            return solve(payload)
        if action == "notes":
            from docx import Document

            files = upload_list(payload)
            require(len(files) == 1, "Choose one Word file.")
            doc = Document(io.BytesIO(files[0].valid(("docx",)).data))
            lines = [p.text for p in doc.paragraphs]
            lines.extend(
                " | ".join(c.text for c in r.cells) for t in doc.tables for r in t.rows
            )
            return {"text": safe_text("\n".join(lines))}
        if action == "pdf":
            from .pdf_tools import process

            files = upload_list(payload)
            options = payload.get("opts", {})
            require(isinstance(options, dict), "Invalid PDF settings.")
            with document_lock:
                return process(payload.get("op"), files, options)
        if action in ("quiz", "map", "study"):
            from . import study_intelligence as intelligence, study_tools
            n = bounded(payload.get("count", 8), 1, 40, "count")
            kind = action if action != "study" else payload.get("kind", "cards")
            require(kind in ("quiz", "map", "cards", "formula", "guide"), "Choose a study tool.")
            topic_only = payload.get("topicOnly") is True
            use_ai = payload.get("useAI") is True or topic_only
            if use_ai:
                require(kind != "formula", "Formula extraction requires source notes.")
                require(payload.get("consent") is True, "Confirm sending study material to Gemini.")
                from .study_ai import generate
                return generate(kind, payload.get("text", ""), payload.get("topic", ""),
                                min(n, 12), topic_only)
            text = safe_text(payload.get("text"))
            if kind == "quiz":
                return {"items": intelligence.make_quiz(text, n, payload.get("seed", 0))}
            if kind == "map":
                return intelligence.concept_map(text, str(payload.get("topic", "")), min(n, 8))
            if kind == "guide":
                return intelligence.revision_guide(text, n)
            formulas = study_tools.extract_formulas(text)
            cards = intelligence.flashcards(text, n)
            for f in formulas:
                name = f["name"] or f["formula"].split("=")[0].strip()
                card = dict(front="Write the formula for " + name + ".",
                            back=f["formula"], source=f["source"])
                if card["front"] not in {c["front"] for c in cards}:
                    cards.append(card)
            if kind == "cards":
                require(cards, "Add complete facts or formulas to make flashcards.")
            return {"cards": cards[:n], "formulas": formulas}
        if action in ("chat", "image"):
            from . import creative_tools

            return getattr(creative_tools, action)(payload)
        raise InputError("Unknown workspace request.")
