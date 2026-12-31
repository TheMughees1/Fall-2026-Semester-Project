"""Office and raster conversions. Output files are new, validated in-memory copies."""

import base64
import html
import io
import re
import zipfile

import pymupdf as pdf
from PIL import Image, ImageOps

from .common import MAX_OUTPUT, InputError, require


def raster(page, dpi=150, fmt="png", quality=90):
    scale = dpi / 72
    w, h = page.rect.width, page.rect.height
    require(
        w > 0 and h > 0 and w * h * scale**2 <= 18000000 and max(w, h) * scale < 13000,
        "The page is too large at this resolution. Try a lower DPI.",
    )
    pix = page.get_pixmap(matrix=pdf.Matrix(scale, scale), alpha=False)
    return pix.tobytes(fmt, jpg_quality=quality)


def output_office(document):
    stream = io.BytesIO()
    document.save(stream)
    with zipfile.ZipFile(stream) as z:
        require(z.testzip() is None, "Office export did not pass verification.")
    return stream.getvalue()


def image_stream(raw):
    try:
        with Image.open(io.BytesIO(raw), formats=["PNG", "JPEG", "WEBP"]) as img:
            require(
                img.width * img.height <= 24000000,
                "Choose an image below 24 megapixels.",
            )
            img = ImageOps.exif_transpose(img)
            if "A" in img.getbands() or img.mode == "P":
                rgba = img.convert("RGBA")
                bg = Image.new("RGB", rgba.size, "white")
                bg.paste(rgba, mask=rgba.getchannel("A"))
                img = bg
            out = io.BytesIO()
            img.convert("RGB").save(out, "JPEG", quality=94, optimize=True)
            return out.getvalue(), img.width, img.height
    except (ValueError, InputError):
        raise
    except Exception as exc:
        raise InputError("Unreadable image. Choose a valid JPG, PNG or WebP.") from exc


def images_to_pdf(files, layout="a4"):
    with pdf.open() as d:
        for file in files:
            data, w, h = image_stream(file.valid(("jpg", "jpeg", "png", "webp")).data)
            if layout == "fit":
                pw, ph = w * 0.75, h * 0.75
                pad = 0
            else:
                pw, ph = (842, 595) if w > h else (595, 842)
                pad = 22
            page = d.new_page(width=pw, height=ph)
            page.insert_image(
                pdf.Rect(pad, pad, pw - pad, ph - pad),
                stream=data,
                keep_proportion=True,
            )
        return d.tobytes(garbage=4, deflate=True)


def as_word(doc, indices, mode):
    from docx import Document
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.shared import Inches, Pt

    output = Document()
    section = output.sections[0]
    section.left_margin = section.right_margin = Inches(0.68)
    section.top_margin = section.bottom_margin = Inches(0.6)
    section.page_width = Inches(8.27)
    section.page_height = Inches(11.69)
    for position, index in enumerate(indices):
        if position:
            output.add_page_break()
        page = doc[index]
        blocks = page.get_text(
            "dict", flags=pdf.TEXTFLAGS_DICT & ~pdf.TEXT_PRESERVE_IMAGES, sort=True
        )["blocks"]
        blocks = [b for b in blocks if b.get("lines")]
        if mode == "visual" or not blocks:
            width = min(6.8, 9.9 * page.rect.width / page.rect.height)
            output.add_picture(io.BytesIO(raster(page, 135)), width=Inches(width))
            output.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
        else:
            for b in blocks:
                par = output.add_paragraph()
                par.paragraph_format.space_after = Pt(7)
                for ln, line in enumerate(b["lines"]):
                    if ln:
                        par.add_run().add_break()
                    for span in line["spans"]:
                        clean = re.sub(
                            r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", span["text"]
                        )
                        run = par.add_run(clean)
                        run.font.size = Pt(max(8, min(28, span["size"])))
                        run.bold = bool(span["flags"] & 16)
                        run.italic = bool(span["flags"] & 2)
        require(len(output.paragraphs) < 40000, "Use fewer PDF pages.")
    return output_office(output)


def word_to_pdf(raw):
    """Reflow ordinary paragraphs, basic formatting, tables and embedded pictures."""
    from docx import Document
    from docx.oxml.ns import qn
    from docx.table import Table

    word = Document(io.BytesIO(raw))
    chunks = []
    images = 0
    for item in word.iter_inner_content():
        if isinstance(item, Table):
            chunks.append("<table>")
            for row in item.rows:
                chunks.append(
                    "<tr>"
                    + "".join(
                        "<td>" + html.escape(cell.text).replace("\n", "<br>") + "</td>"
                        for cell in row.cells
                    )
                    + "</tr>"
                )
            chunks.append("</table>")
            continue
        tag = {
            "Title": "h1",
            "Heading 1": "h1",
            "Heading 2": "h2",
            "Heading 3": "h3",
        }.get(item.style.name, "p")
        align = {1: "center", 2: "right", 3: "justify"}.get(item.alignment, "left")
        content = []
        if "List" in item.style.name:
            content.append("• ")
        for run in item.runs:
            text = html.escape(run.text).replace("\n", "<br>")
            if run.bold:
                text = "<b>" + text + "</b>"
            if run.italic:
                text = "<i>" + text + "</i>"
            if run.underline:
                text = "<u>" + text + "</u>"
            content.append(text)
            for blip in run._element.xpath(".//a:blip"):
                rel = blip.get(qn("r:embed"))
                if not rel or rel not in word.part.related_parts:
                    continue
                data = word.part.related_parts[rel].blob
                images += len(data)
                require(images <= 24000000, "Too much embedded image data.")
                try:
                    jpg, w, h = image_stream(data)
                except (InputError, ValueError):
                    continue
                encoded = base64.b64encode(jpg).decode()
                width = min(450, w * 0.72, 590 * w / h)
                content.append(
                    f'<img src="data:image/jpeg;base64,{encoded}" style="width:{width}pt">'
                )
        body = "".join(content) or html.escape(item.text) or "&#160;"
        chunks.append(f'<{tag} style="text-align:{align}">{body}</{tag}>')
        if item._element.xpath('.//w:br[@w:type="page"]'):
            chunks.append('<p style="page-break-after:always"></p>')
    require(chunks, "No convertible text or images in this DOCX.")
    css = "body{font-family:sans-serif;font-size:11pt;line-height:1.34;color:#141b2c} p{margin:0 0 8pt} h1,h2,h3{color:#293264} table{border-collapse:collapse;width:100%} td{border:.6pt solid #9298ad;padding:5pt}"
    story = pdf.Story(html="".join(chunks), user_css=css)
    out = io.BytesIO()
    writer = pdf.DocumentWriter(out)
    more = True
    pages = 0
    while more:
        pages += 1
        require(pages <= 300, "Split this Word file into shorter documents.")
        dev = writer.begin_page(pdf.Rect(0, 0, 595, 842))
        more, _ = story.place(pdf.Rect(44, 42, 551, 800))
        story.draw(dev)
        writer.end_page()
    writer.close()
    return out.getvalue()


def as_excel(doc, indices):
    from openpyxl import Workbook
    from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    workbook = Workbook()
    workbook.remove(workbook.active)
    total = 0
    for idx in indices:
        p = doc[idx]
        rows = []
        try:
            tables = p.find_tables()
            for table in tables.tables:
                rows.extend(table.extract())
        except (RuntimeError, ValueError):
            rows = []
        if not rows:
            groups = {}
            for x, y, u, v, word, *_ in sorted(
                p.get_text("words"), key=lambda k: (round(k[1] / 4), k[0])
            ):
                groups.setdefault(round(y / 4), []).append((x, u, word))
            for line in groups.values():
                row = []
                end = None
                for x, u, word in line:
                    if end is None or x - end > 14:
                        row.append(word)
                    else:
                        row[-1] += " " + word
                    end = u
                if row:
                    rows.append(row)
        ws = workbook.create_sheet(f"Page {idx + 1}")
        widths = {}
        for i, row in enumerate(rows, 1):
            total += len(row)
            require(total < 150000, "Choose fewer pages for spreadsheet export.")
            for j, v in enumerate(row, 1):
                text = ILLEGAL_CHARACTERS_RE.sub("", str(v or ""))[:32767]
                cell = ws.cell(i, j)
                if re.fullmatch(r"-?(?:0|[1-9]\d{0,12})(?:\.\d{1,6})?", text):
                    cell.value = float(text)
                else:
                    cell.value = text
                    cell.data_type = "s"
                cell.alignment = Alignment(vertical="top", wrap_text=True)
                widths[j] = min(68, max(widths.get(j, 13), len(text) + 3))
                if i == 1:
                    cell.fill = PatternFill("solid", fgColor="403482")
                    cell.font = Font(bold=True, color="FFFFFF")
        for j, v in widths.items():
            ws.column_dimensions[get_column_letter(j)].width = v
        ws.freeze_panes = "A2"
        if not rows:
            ws["A1"] = "No selectable text on this page. Use OCR."
    require(total, "No readable table or text. Run OCR first.")
    return output_office(workbook)


def as_slides(doc, indices):
    from pptx import Presentation
    from pptx.util import Inches

    output = Presentation()
    output.slide_width = Inches(13.333)
    output.slide_height = Inches(7.5)
    size = 0
    for i in indices:
        page = doc[i]
        slide = output.slides.add_slide(output.slide_layouts[6])
        data = raster(page, 150, "jpeg", 92)
        size += len(data)
        require(size < MAX_OUTPUT, "Choose fewer pages for slides.")
        rect = page.rect
        ratio = min(output.slide_width / rect.width, output.slide_height / rect.height)
        w, h = int(rect.width * ratio), int(rect.height * ratio)
        slide.shapes.add_picture(
            io.BytesIO(data),
            (output.slide_width - w) // 2,
            (output.slide_height - h) // 2,
            w,
            h,
        )
        text = page.get_text().strip()
        if text:
            slide.notes_slide.notes_text_frame.text = text[:25000]
    return output_office(output)


def ocr_word(pages):
    """Reflow recognised text into editable paragraphs, with a page break per scan."""
    from docx import Document
    from docx.oxml import OxmlElement
    from docx.shared import Pt

    word = Document()
    for page_no, row in enumerate(pages):
        for index, line in enumerate(row["text"].split("\n")):
            line = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", line)
            para = word.add_paragraph()
            para.paragraph_format.page_break_before = bool(index == 0 and page_no)
            para.paragraph_format.space_after = Pt(4)
            run = para.add_run(line)
            run.font.size = Pt(12)
            if re.search(r"[\u0600-\u06ff]", line):
                para._p.get_or_add_pPr().append(OxmlElement("w:bidi"))
                run.font.rtl = True
    return output_office(word)
