"""PDF operations. Each request is isolated. PyMuPDF access is serialized by the server."""

import io
import re
import zipfile
from contextlib import contextmanager

import pymupdf as pdf

from .common import BASE, MAX_OUTPUT, InputError, bounded, require, result, safe_text
from .conversions import (
    as_excel,
    as_slides,
    as_word,
    images_to_pdf,
    raster,
    word_to_pdf,
)
from .text_search import answer, summarize

GROUPS = {
    1: [
        "summary",
        "ask",
        "pdf_word",
        "word_pdf",
        "jpg",
        "png",
        "image_pdf",
        "excel",
        "ppt",
    ],
    2: ["merge", "split", "compress"],
    3: ["delete", "rearrange", "rotate", "watermark", "numbers", "extract", "ocr"],
    4: ["protect", "unlock"],
}


def page_indices(s, n):
    if not s or not str(s).strip():
        return list(range(n))
    require(
        isinstance(s, str) and len(s) <= 3000, "Use page numbers separated by commas."
    )
    out = []
    for part in s.split(","):
        m = re.fullmatch(r"\s*(\d{1,5})\s*(?:[-–]\s*(\d{1,5})\s*)?", part)
        require(m, "Use page ranges like 1,3-5 or 5-3,1.")
        a, b = int(m[1]), int(m[2] or m[1])
        require(1 <= min(a, b) and max(a, b) <= n, f"Page range must be within 1–{n}.")
        d = 1 if b >= a else -1
        out.extend(range(a - 1, b - 1 + d, d))
        require(len(out) <= n, "Each page can be selected only once.")
    require(len(out) == len(set(out)), "Enter each page only once.")
    return out


@contextmanager
def open_pdf(upload, password=""):
    upload.valid(("pdf",))
    try:
        doc = pdf.open(stream=upload.data, filetype="pdf")
    except Exception as ex:
        raise InputError(
            "Unable to open this PDF. Check whether the file is complete."
        ) from ex
    try:
        # MuPDF retries blank-password authentication when rechecking needs_pass.
        # Capture this state once, before authenticating the reader.
        doc.sightline_was_locked = bool(doc.needs_pass)
        if doc.sightline_was_locked:
            require(
                isinstance(password, str) and password and doc.authenticate(password),
                "Enter the correct PDF password.",
            )
        require(0 < len(doc) <= 350, "Choose a document with 1 to 350 pages.")
        yield doc
    finally:
        doc.close()


def checked_pdf(data, password=""):
    require(
        data.startswith(b"%PDF-") and b"%%EOF" in data[-4096:],
        "PDF export failed verification.",
    )
    with pdf.open(stream=data, filetype="pdf") as check:
        if password:
            require(
                check.needs_pass and check.authenticate(password),
                "Password verification failed.",
            )
        else:
            require(not check.needs_pass, "This output still requires a password.")
        require(len(check) > 0, "The output would have no pages.")
        check.load_page(len(check) - 1)
    return data


def save(doc, password=""):
    options = {
        "garbage": 4,
        "deflate": True,
        "use_objstms": 1,
        "deflate_fonts": True,
        "deflate_images": True,
    }
    if password:
        options.update(
            encryption=pdf.PDF_ENCRYPT_AES_256, owner_pw=password, user_pw=password
        )
    else:
        options.update(encryption=pdf.PDF_ENCRYPT_NONE)
    return checked_pdf(doc.tobytes(**options), password)


def read_pages(doc, indices, scan=False, lang="eng", dpi=180):
    require(lang in ("eng", "urd", "eng+urd"), "Choose English, Urdu or both.")
    require(not scan or len(indices) <= 25, "Use up to 25 pages per OCR batch.")
    pages = []
    total = 0
    for i in indices:
        p = doc[i]
        if scan:
            require(
                p.rect.width * p.rect.height * (dpi / 72) ** 2 < 18000000,
                "Page too large for OCR. Lower the DPI.",
            )
            tp = p.get_textpage_ocr(
                language=lang, full=True, dpi=dpi, tessdata=str(BASE / "tessdata")
            )
            text = p.get_text("text", textpage=tp, sort=True)
        else:
            text = p.get_text("text", sort=True)
        total += len(text)
        require(total < 650000, "Choose a smaller page range for text extraction.")
        pages.append({"page": i + 1, "text": text.strip()})
    require(
        any(p["text"] for p in pages),
        "No readable text found. Run OCR for a scanned PDF.",
    )
    return pages


def transform_text(doc, indices, options, numbered):
    value = str(options.get("mark", "")).strip()[:100]
    start = bounded(options.get("start", 1), 1, 99999, "first page number")
    opacity = bounded(options.get("opacity", 22), 5, 100, "opacity") / 100
    if not numbered:
        require(value, "Enter watermark text.")
    for k, i in enumerate(indices):
        page = doc[i]
        if page.rotation:
            page.remove_rotation()
        w, h = page.rect.width, page.rect.height
        if numbered:
            y = 12 if options.get("position") == "top" else h - 28
            page.insert_textbox(
                pdf.Rect(10, y, w - 10, y + 21),
                str(start + k),
                fontsize=11,
                align=1,
                color=(0.16, 0.19, 0.30),
            )
        else:
            import html

            fit = min(64, w * 1.4 / max(3, len(value)))
            spare, _ = page.insert_htmlbox(
                pdf.Rect(12, h * 0.35, w - 12, h * 0.65),
                f'<div style="font:bold {fit}pt sans-serif;text-align:center;color:#564097">{html.escape(value)}</div>',
                opacity=opacity,
            )
            require(spare >= 0, "The watermark does not fit on a selected page.")


def bundle(pairs):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=3) as z:
        for name, data in pairs:
            z.writestr(name, data)
            require(
                out.tell() <= MAX_OUTPUT, "Reduce the page count or image resolution."
            )
    with zipfile.ZipFile(out) as z:
        require(z.testzip() is None, "ZIP verification failed.")
    return out.getvalue()


def one(doc, i):
    with pdf.open() as part:
        part.insert_pdf(doc, from_page=i, to_page=i)
        return save(part)


def process(op, files, opts):
    require(any(op in group for group in GROUPS.values()), "Choose a PDF tool.")
    require(files, "Choose your input file first.")
    require(
        len(files) == 1 or op in ("merge", "image_pdf"),
        "Choose one input file for this tool.",
    )
    if op == "word_pdf":
        return result(
            "Converted.pdf", checked_pdf(word_to_pdf(files[0].valid(("docx",)).data))
        )
    if op == "image_pdf":
        return result(
            "Images.pdf", checked_pdf(images_to_pdf(files, opts.get("layout", "a4")))
        )
    password = opts.get("password", "")
    if op == "merge":
        require(len(files) >= 2, "Choose at least two PDFs to merge.")
        with pdf.open() as target:
            for f in files:
                with open_pdf(f, password) as source:
                    require(
                        len(target) + len(source) <= 350,
                        "Merge up to 350 pages per run.",
                    )
                    target.insert_pdf(source)
            return result("Merged.pdf", save(target), pages=len(target))
    with open_pdf(files[0], password) as doc:
        if op == "unlock":
            require(doc.sightline_was_locked, "This PDF has no open password.")
            data = save(doc)
            with pdf.open(stream=data, filetype="pdf") as opened:
                require(len(opened) == len(doc), "The unlocked page count changed.")
                for i in range(len(doc)):
                    require(
                        opened[i].get_text() == doc[i].get_text(),
                        "The unlocked text changed. The original is still intact.",
                    )
            return result("Unlocked.pdf", data)
        if op == "protect":
            pw = safe_text(opts.get("newPassword", ""), 120)
            require(
                len(pw) >= 8
                and len(pw.encode()) <= 120
                and pw == opts.get("newPassword"),
                "Use at least eight characters, no outer spaces and at most 120 UTF-8 bytes.",
            )
            require(pw == opts.get("confirm"), "The two new passwords do not match.")
            return result("Protected.pdf", save(doc, pw))
        sel = opts.get("pages", "")
        indices = page_indices(sel, len(doc))
        dpi = bounded(opts.get("dpi", 150), 72, 300, "DPI")
        if op in ("summary", "ask", "extract", "ocr"):
            pages = read_pages(
                doc,
                indices,
                op == "ocr" or bool(opts.get("scan")),
                opts.get("lang", "eng"),
                dpi,
            )
            if op == "summary":
                return summarize(
                    pages, bounded(opts.get("length", 5), 1, 15, "sentence count")
                )
            if op == "ask":
                return answer(pages, opts.get("question", ""))
            return {"pages": pages}
        if op in ("jpg", "png"):

            def render(i):
                return raster(
                    doc[i],
                    dpi,
                    "jpeg" if op == "jpg" else "png",
                    bounded(opts.get("quality", 91), 35, 100, "JPEG quality"),
                )

            if len(indices) == 1:
                return result(f"Page-{indices[0] + 1}.{op}", render(indices[0]))
            return result(
                "Pages-" + op.upper() + ".zip",
                bundle((f"Page-{i + 1:03d}.{op}", render(i)) for i in indices),
            )
        if op == "pdf_word" and opts.get("wordMode") == "ocr":
            from .conversions import ocr_word

            lines = read_pages(doc, indices, True, opts.get("lang", "eng"), dpi)
            return result(
                "Recognised.docx",
                ocr_word(lines),
                notice="Check OCR spelling, names and numbers before sharing.",
            )
        if op == "pdf_word":
            return result(
                "Document.docx", as_word(doc, indices, opts.get("wordMode", "editable"))
            )
        if op == "excel":
            return result("Tables.xlsx", as_excel(doc, indices))
        if op == "ppt":
            return result("Presentation.pptx", as_slides(doc, indices))
        if op == "split" and opts.get("splitMode") == "each":
            return result(
                "Separate-pages.zip",
                bundle((f"Page-{i + 1:03d}.pdf", one(doc, i)) for i in indices),
            )
        if op == "compress":
            profile = opts.get("profile", "balanced")
            if profile != "lossless":
                target = 100 if profile == "small" else 150
                doc.rewrite_images(
                    dpi_threshold=target + 30,
                    dpi_target=target,
                    quality=55 if profile == "small" else 80,
                )
            data = save(doc)
            if len(data) >= len(files[0].data):
                return result(
                    "Original-size.pdf",
                    files[0].data,
                    notice="No smaller copy was produced. The original is available unchanged.",
                )
            return result(
                "Compressed.pdf",
                data,
                notice=f"Reduced by {1 - len(data) / len(files[0].data):.1%}.",
            )
        if op == "split":
            doc.select(indices)
        elif op == "rearrange":
            require(
                len(indices) == len(doc),
                "Include every page once to rearrange. Use Split for a subset.",
            )
            doc.select(indices)
        elif op == "delete":
            require(
                sel.strip() and len(indices) < len(doc),
                "Specify pages to remove and leave at least one page.",
            )
            doc.delete_pages(sorted(indices))
        elif op == "rotate":
            deg = int(opts.get("rotation", 90))
            require(deg in (90, 180, 270), "Select a valid rotation.")
            for n in indices:
                pg = doc[n]
                pg.set_rotation((pg.rotation + deg) % 360)
        elif op in ("numbers", "watermark"):
            transform_text(doc, indices, opts, op == "numbers")
        else:
            raise InputError("Unsupported PDF operation.")
        return result(op.capitalize() + ".pdf", save(doc), pages=len(doc))
