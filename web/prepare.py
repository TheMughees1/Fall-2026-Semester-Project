"""Unpack the models used by the offline CPU worker (Python standard library)."""

import hashlib
import json
import struct
import zipfile
from io import BytesIO
from pathlib import Path

base = Path(__file__).resolve().parent
folder = base / "submodels"
folder.mkdir(exist_ok=True)
root = base.parent
origin = json.loads((root / "docs/models.json").read_text("utf8"))


def model(name):
    path = "models/" + name
    buf = (root / path).read_bytes()
    if hashlib.sha256(buf).hexdigest() != origin[path]["sha256"]:
        raise ValueError("Wrong model revision: " + name)
    return buf


def extract(data):
    with zipfile.ZipFile(BytesIO(data)) as arc:
        for key in arc.namelist():
            if key.endswith(".task"):
                extract(arc.read(key))
            elif key.endswith(".tflite") and key != "face_detector.tflite":
                (folder / Path(key).name).write_bytes(arc.read(key))


for key in ["hands.task"]:
    extract(model(key))

# The fixed-anchor table lives in the detector's V001 FlatBuffer metadata.
buf = model("objects.tflite")


def integer(n):
    return struct.unpack_from("<i", buf, n)[0]


def ref(n):
    return n + integer(n)


def field(obj, k):
    offset = struct.unpack_from("<H", buf, obj - integer(obj) + 4 + 2 * k)[0]
    if not offset:
        raise ValueError("Unexpected detector metadata.")
    return obj + offset


detector = ref(buf.index(b"V001") - 4)
anchors = ref(field(ref(field(ref(field(detector, 1)), 0)), 0))
if integer(anchors) != 19206:
    raise ValueError("Expected 19206 anchors.")
with (folder / "anchors.bin").open("wb") as file:
    for j in range(integer(anchors)):
        row = ref(anchors + 4 + j * 4)
        for index in range(4):
            off = field(row, index)
            file.write(buf[off : off + 4])
