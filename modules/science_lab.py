"""Create editable lab reports and blank class worksheets, entirely in memory."""

import base64
import binascii
from io import BytesIO
import re
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from PIL import Image
from .common import InputError, image_bytes, require, result

PREFIX = "data:image/jpeg;base64,"
CREDIT = (
    "Anatomy adapted from BodyParts3D © The Database Center for Life Science, "
    "Écorché by Charleeh and Z-Anatomy contributors. Simplified and recoloured. "
    "CC BY-SA 4.0 · https://creativecommons.org/licenses/by-sa/4.0/ · github.com/Charleeh/ecorche"
)


def field_text(row, key, limit=1500):
    value = row.get(key, "")
    require(isinstance(value, str) and len(value) <= limit, "Invalid notebook field.")
    return re.sub(
        r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]", "", value
    ).strip()


def snapshot(source):
    require(
        isinstance(source, str) and source.startswith(PREFIX) and len(source) <= 260000,
        "Choose a smaller lab snapshot.",
    )
    try:
        raw = base64.b64decode(source[len(PREFIX) :], validate=True)
        with Image.open(BytesIO(raw), formats=["JPEG"]) as photo:
            w, h = photo.size
            require(1 <= w <= 1600 and 1 <= h <= 1600, "The snapshot is too large.")
            clean = image_bytes(photo.convert("RGB"), "JPEG", 91)
            return BytesIO(clean), min(5.9, 3.25 * w / h)
    except (binascii.Error, OSError, Image.DecompressionBombError) as exc:
        raise InputError("Unable to read the lab snapshot.") from exc


def make_document(payload):
    rows = payload.get("entries")
    require(
        isinstance(rows, list) and 1 <= len(rows) <= 25,
        "Choose between 1 and 25 observations.",
    )
    worksheet = payload.get("worksheet") is True
    doc = Document()
    sec = doc.sections[0]
    sec.page_width = Inches(8.27)
    sec.page_height = Inches(11.69)
    sec.top_margin = sec.bottom_margin = Inches(0.72)
    sec.left_margin = sec.right_margin = Inches(0.88)
    title = "Class worksheet" if worksheet else "Lab notebook"
    doc.core_properties.title = "Sightline · " + title
    doc.core_properties.author = "Sightline"
    base = doc.styles["Normal"]
    base.font.name = "Calibri"
    base.font.size = Pt(11)
    base.font.color.rgb = RGBColor.from_string("21334C")
    base.paragraph_format.space_after = Pt(6)

    def accent(p, label, size=10):
        t = p.add_run(label)
        t.font.size = Pt(size)
        t.bold = True
        t.font.color.rgb = RGBColor.from_string("007664")

    def field(key, body):
        p = doc.add_paragraph()
        accent(p, key.upper() + "    ")
        p.add_run(body)

    accent(sec.header.paragraphs[0], "SIGHTLINE     /     VIRTUAL SCIENCE LABORATORY")
    sec.footer.paragraphs[0].add_run(
        title + "     •     Classroom simulation"
    ).font.size = Pt(9)
    for index, row in enumerate(rows, 1):
        require(isinstance(row, dict), "Invalid lab entry.")
        heading = field_text(row, "title", 100)
        require(
            heading and field_text(row, "question"), "Missing lab title or question."
        )
        if index > 1:
            doc.add_page_break()
        accent(
            doc.add_paragraph(),
            f"{index:02d}     /     {len(rows):02d}      •      " + heading.upper(),
        )
        h = doc.add_paragraph().add_run(field_text(row, "subtitle", 160) or heading)
        h.bold = True
        h.font.size = Pt(23)
        if worksheet:
            doc.add_paragraph(
                "Name    ______________________        Group    __________        Date    __________"
            )
        else:
            doc.add_paragraph(field_text(row, "date", 100))
        field("Setup", field_text(row, "setup") or "Use the selected model.")
        if not worksheet:
            photo, width = snapshot(row.get("img"))
            picture = doc.add_paragraph()
            picture.alignment = 1
            picture.add_run().add_picture(photo, width=Inches(width))
            field("Readings", field_text(row, "results"))
            field(
                "Observation",
                field_text(row, "note", 900) or "______________________________",
            )
            if heading == "3D Human Anatomy":
                doc.add_paragraph(CREDIT).runs[0].font.size = Pt(8)
        field("Question", field_text(row, "question"))
        if worksheet:
            for key in (
                "Predict the outcome",
                "Change one variable",
                "Record your findings",
                "Explain your result",
            ):
                accent(doc.add_paragraph(), key.upper())
                for _ in range(2):
                    doc.add_paragraph("_" * 66)
        elif row.get("teacher") is True:
            field("Explanation", field_text(row, "answer"))
    out = BytesIO()
    doc.save(out)
    name = "Sightline-Worksheet.docx" if worksheet else "Sightline-Notebook.docx"
    return result(name, out.getvalue())
