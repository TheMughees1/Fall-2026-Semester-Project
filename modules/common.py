"""Shared input validation and in-memory downloads."""

import base64
import hashlib
import io
import json
import re
import zipfile
from dataclasses import dataclass
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
MAX_UPLOAD = 32 * 1024**2
MAX_OUTPUT = 72 * 1024**2
SOURCES = json.loads((BASE / "docs/models.json").read_text("utf-8"))


class InputError(ValueError):
    """A message designed for the person using the app."""


def require(ok, message):
    if not ok:
        raise InputError(message)


def bounded(n, lo, hi, label):
    try:
        n = int(n)
    except (ValueError, TypeError):
        raise InputError(f"Use a whole number for {label}.") from None
    require(lo <= n <= hi, f"Choose {label} between {lo} and {hi}.")
    return n


def safe_text(text, limit=200000):
    require(isinstance(text, str) and text.strip(), "Enter some text first.")
    require(len(text) <= limit, f"Use up to {limit:,} characters.")
    return text.strip()


def checked_asset(path):
    d = (BASE / path).read_bytes()
    require(
        hashlib.sha256(d).hexdigest() == SOURCES[path]["sha256"],
        f"Invalid asset {path}. Extract a fresh copy.",
    )
    return d


@dataclass(frozen=True)
class Upload:
    name: str
    data: bytes

    def valid(self, extensions):
        require(
            isinstance(self.name, str)
            and len(self.name) <= 240
            and not re.search(r"[\\/\x00]", self.name),
            "Invalid file name.",
        )
        require(
            0 < len(self.data) <= MAX_UPLOAD, "Choose a non-empty file under 32 MB."
        )
        ext = Path(self.name).suffix.lower().lstrip(".")
        require(ext in extensions, "Expected " + ", ".join(extensions).upper() + ".")
        if ext == "pdf":
            require(
                b"%PDF-" in self.data[:1024] and b"%%EOF" in self.data[-8192:],
                "Incomplete or invalid PDF. Download the original again.",
            )
        if ext == "docx":
            check_docx(self.data)
        return self


def check_docx(buf):
    try:
        with zipfile.ZipFile(io.BytesIO(buf)) as z:
            info = z.infolist()
            require(
                len(info) < 3000 and sum(i.file_size for i in info) < 100 * 1024**2,
                "This Word file is too large when unpacked.",
            )
            require(
                "word/document.xml" in z.namelist()
                and "[Content_Types].xml" in z.namelist(),
                "Select a real DOCX file.",
            )
            for i in info:
                require(
                    not (i.flag_bits & 1)
                    and "vbaproject.bin" not in i.filename.lower(),
                    "Use a DOCX without macros or encryption.",
                )
                if i.filename.endswith((".xml", ".rels")):
                    require(
                        b"<!DOCTYPE" not in z.read(i).upper(),
                        "Unsupported document markup.",
                    )
            require(z.testzip() is None, "The Word archive is damaged.")
    except (zipfile.BadZipFile, RuntimeError, EOFError) as exc:
        raise InputError("This DOCX archive cannot be read.") from exc


def upload_list(payload):
    files = payload.get("files", [])
    require(isinstance(files, list) and len(files) <= 24, "Choose up to 24 files.")
    output = []
    total = 0
    for entry in files:
        require(isinstance(entry, dict), "Choose a valid file.")
        try:
            buf = base64.b64decode(entry.get("b64", ""), validate=True)
        except (TypeError, ValueError):
            raise InputError("Invalid file content.") from None
        total += len(buf)
        require(total <= MAX_UPLOAD, "The combined upload exceeds 32 MB.")
        output.append(Upload(entry.get("name", ""), buf))
    return output


def result(name, buf, **more):
    require(
        0 < len(buf) <= MAX_OUTPUT,
        "Output is too large or empty. Use fewer pages or lower the resolution.",
    )
    return {"name": name, "b64": base64.b64encode(buf).decode("ascii"), **more}


def image_bytes(data, format_name="PNG", quality=90):
    out = io.BytesIO()
    data.save(out, format_name, quality=quality)
    return out.getvalue()
