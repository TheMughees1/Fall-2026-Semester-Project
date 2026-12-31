"""AI General Object Detection v2 - two-model detector.

Why two models?
  v1 used only the SMALL YOLO-World model (yolov8s-worldv2) with ~130
  competing text prompts and a very low 0.15 confidence.  Result: many
  objects missed, and many of the boxes it did draw had wrong labels.

  v2 uses:
    1. YOLO11m (COCO)        - very accurate for common objects
                               (person, chair, sofa, tv, laptop, phone,
                               bottle, cup, book, bed, table, ...)
    2. YOLOv8m-World         - bigger World model, short duplicate-free
                               prompt list for everything COCO lacks
                               (wardrobe, ceiling fan, curtain, lamp,
                               pillow, charger, shoe, ...)
  Detections from both are merged and de-duplicated (one box per physical
  object, highest confidence wins), so the same chair is not labelled
  "chair" + "armchair" + "office chair" at the same time.

  For photos, the COCO model also runs on 4 overlapping tiles of the
  image (sliced inference).  Small/far objects in a wide room shot become
  much bigger inside a tile, so far fewer of them are missed.
"""
from functools import lru_cache

import cv2
import numpy as np
from ultralytics import YOLO, YOLOWorld

from .object_vocabulary import (
    COCO_DISPLAY_NAMES, COCO_ROOM_CLASSES, FIXTURE_CLASSES,
    FIXTURE_CONTEXT, WORLD_OBJECT_CLASSES,
)

COCO_MODEL = "yolo11m.pt"            # ~41 MB, downloads once
WORLD_MODEL = "yolov8m-worldv2.pt"   # ~57 MB, downloads once

# Sensitivity presets.
MODES = {
    # Kam boxes, lekin jo aaye wo zyada tar sahi.
    "accurate": dict(coco_conf=0.38, world_conf=0.34, fixture_conf=0.30,
                     tiles=False, world_tiles=False, tta=False),
    # Default: miss bhi kam, galat bhi kam.
    "balanced": dict(coco_conf=0.28, world_conf=0.24, fixture_conf=0.18,
                     tiles=True, world_tiles=False, tta=False),
    # Sab kuch dhundne ki koshish; kuch galat boxes bhi aa sakte hain.
    "max": dict(coco_conf=0.18, world_conf=0.14, fixture_conf=0.12,
                tiles=True, world_tiles=True, tta=True),
}

# Some labels are common false positives at low scores (a portrait photo
# detected as "person", a pendant light as "ceiling fan", a radiator as
# "air conditioner"), so they need a higher bar than the rest.
MIN_CONF = {"person": 0.45, "ceiling fan": 0.45, "air conditioner": 0.30}

# Labels that often land on the SAME physical object.  If two of them
# overlap moderately, only the stronger one is kept.
SAME_OBJECT_GROUPS = [
    {"chair", "armchair", "stool", "bench", "side table"},
    {"table", "side table", "desk", "dressing table"},
    {"cabinet", "drawer unit", "wardrobe", "bookshelf"},
    {"picture frame", "television"},
    {"table lamp", "ceiling light", "ceiling fan"},
    {"bed", "mattress"},
    {"pillow", "cushion"},
    {"shoe", "sandal", "slipper"},
    {"eyeglasses", "sunglasses"},
    {"shirt", "jacket", "dress"},
    {"cooking pot", "frying pan", "kettle"},
    {"plate", "bowl"},
    {"book", "notebook"},
    {"sofa", "armchair"},
]


def _use_half():
    try:
        import torch
        return torch.cuda.is_available()
    except Exception:
        return False


@lru_cache(maxsize=1)
def load_coco():
    return YOLO(COCO_MODEL)


@lru_cache(maxsize=1)
def load_world():
    """World model for extra objects.

    NOTE: set_classes() runs the CLIP text encoder and is SLOW (v1 called
    it on every single detection - that alone could take many seconds per
    photo).  Here it runs once at load, and again only if the user changes
    the extra-names list.
    """
    model = YOLOWorld(WORLD_MODEL)
    model.set_classes(WORLD_OBJECT_CLASSES)
    return model


@lru_cache(maxsize=1)
def load_fixtures():
    """Second World model instance, fixture prompts only.  A separate
    instance avoids re-encoding prompts when switching lists."""
    model = YOLOWorld(WORLD_MODEL)
    model.set_classes(FIXTURE_CLASSES + FIXTURE_CONTEXT)
    return model


_world_classes_key = None


def _world_with_extras(extra_classes):
    """Return the object World model, updating prompts only on change."""
    global _world_classes_key
    classes = list(WORLD_OBJECT_CLASSES)
    for item in extra_classes or []:
        item = item.strip().lower()
        if item and item not in classes:
            classes.append(item)
    key = tuple(classes)
    model = load_world()
    if key != _world_classes_key:
        if _world_classes_key is not None or classes != WORLD_OBJECT_CLASSES:
            model.set_classes(classes)
        _world_classes_key = key
    return model, classes


# ---------------------------------------------------------------- helpers
def _iou(a, b):
    ax1, ay1, ax2, ay2 = a
    bx1, by1, bx2, by2 = b
    ix1, iy1 = max(ax1, bx1), max(ay1, by1)
    ix2, iy2 = min(ax2, bx2), min(ay2, by2)
    iw, ih = max(0.0, ix2 - ix1), max(0.0, iy2 - iy1)
    inter = iw * ih
    if inter <= 0:
        return 0.0
    area_a = max(0.0, ax2 - ax1) * max(0.0, ay2 - ay1)
    area_b = max(0.0, bx2 - bx1) * max(0.0, by2 - by1)
    union = area_a + area_b - inter
    return inter / union if union > 0 else 0.0


def merge_detections(detections, image_w, image_h):
    """One box per physical object; drop noise boxes.

    A detection is dropped when it overlaps a stronger kept box a lot
    (IoU > 0.55, any label - that is the duplicate/wrong-twin case), or
    overlaps a same-label box moderately (IoU > 0.45).
    """
    img_area = float(image_w * image_h)
    cleaned = []
    for d in detections:
        x1, y1, x2, y2 = d["box"]
        w, h = x2 - x1, y2 - y1
        if w < 10 or h < 10:
            continue                      # tiny noise box
        if (w * h) / img_area > 0.92:
            continue                      # "whole room = rug/curtain" type error
        cleaned.append(d)

    # COCO scores are better calibrated than World scores; give COCO a
    # small ranking bonus so it wins ties over a World twin label.
    def rank(d):
        return d["conf"] + (0.05 if d["source"] == "common" else 0.0)

    large = {"bed", "sofa", "table", "desk", "cabinet", "wardrobe",
             "television", "rug", "window", "curtain", "door"}
    kept = []
    for d in sorted(cleaned, key=rank, reverse=True):
        # A "person" (or pet) almost entirely inside a picture frame / TV
        # is a photo or a screen image, not a real person in the room.
        if d["label"] in {"person", "dog", "cat", "bird"}:
            dx1, dy1, dx2, dy2 = d["box"]
            d_area = max(1.0, (dx2 - dx1) * (dy2 - dy1))
            in_frame = False
            for k in kept:
                if k["label"] not in {"picture frame", "television"}:
                    continue
                kx1, ky1, kx2, ky2 = k["box"]
                iw = max(0.0, min(dx2, kx2) - max(dx1, kx1))
                ih = max(0.0, min(dy2, ky2) - max(dy1, ky1))
                if (iw * ih) / d_area > 0.7:
                    in_frame = True
                    break
            if in_frame:
                continue
        # A ceiling fan is wide and flat; a roughly square "ceiling fan"
        # box is almost always a pendant/ceiling light.
        if d["label"] == "ceiling fan":
            x1, y1, x2, y2 = d["box"]
            if (x2 - x1) < 1.25 * max(1.0, y2 - y1):
                continue
        duplicate = False
        for k in kept:
            iou = _iou(d["box"], k["box"])
            same_group = any(d["label"] in g and k["label"] in g
                             for g in SAME_OBJECT_GROUPS)
            same_label_bar = 0.30 if d["label"] in large else 0.45
            # Same label and this box sits almost entirely inside the
            # kept one = tile partial duplicate of the same object.
            contained = False
            if d["label"] == k["label"]:
                dx1, dy1, dx2, dy2 = d["box"]
                kx1, ky1, kx2, ky2 = k["box"]
                iw = max(0.0, min(dx2, kx2) - max(dx1, kx1))
                ih = max(0.0, min(dy2, ky2) - max(dy1, ky1))
                d_area = max(1.0, (dx2 - dx1) * (dy2 - dy1))
                contained = (iw * ih) / d_area > 0.85
            if (iou > 0.55 or contained
                    or (d["label"] == k["label"] and iou > same_label_bar)
                    or (same_group and iou > 0.35)):
                duplicate = True
                break
        if not duplicate:
            kept.append(d)
    return sorted(kept, key=lambda d: d["conf"], reverse=True)


def _predict(model, image_bgr, conf, imgsz, source, allowed=None,
             display_names=None, offset=(0, 0), tta=False):
    kwargs = dict(source=image_bgr, conf=float(conf), iou=0.5,
                  imgsz=int(imgsz), max_det=120, augment=tta, verbose=False)
    if _use_half():
        kwargs["half"] = True
    result = model.predict(**kwargs)[0]
    out = []
    if result.boxes is None:
        return out
    ox, oy = offset
    for box in result.boxes:
        label = result.names[int(box.cls.item())]
        if allowed is not None and label not in allowed:
            continue
        if float(box.conf.item()) < MIN_CONF.get(label, 0.0):
            continue
        x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
        out.append({
            "label": (display_names or {}).get(label, label),
            "conf": float(box.conf.item()),
            "box": (x1 + ox, y1 + oy, x2 + ox, y2 + oy),
            "source": source,
        })
    return out


def _tiles(image_bgr):
    """4 overlapping tiles (62% of width/height each) with their offsets."""
    h, w = image_bgr.shape[:2]
    tw, th = int(w * 0.62), int(h * 0.62)
    tiles = []
    for y0 in (0, h - th):
        for x0 in (0, w - tw):
            tiles.append((image_bgr[y0:y0 + th, x0:x0 + tw], x0, y0, tw, th))
    return tiles


def _tile_detections(model, image_bgr, conf, imgsz, source, allowed=None,
                     display_names=None):
    """Run a model on tiles; skip boxes cut by a tile's inner edge.

    A box touching an inner tile edge is a partial object; the full-image
    pass (or the overlapping neighbour tile) sees it whole, so keeping the
    partial one would only create a duplicate/wrong box.
    """
    h, w = image_bgr.shape[:2]
    out = []
    for tile, x0, y0, tw, th in _tiles(image_bgr):
        for d in _predict(model, tile, conf, imgsz, source, allowed,
                          display_names, offset=(x0, y0)):
            x1, y1, x2, y2 = d["box"]
            cut = (
                (x0 > 0 and x1 <= x0 + 2) or (x0 + tw < w and x2 >= x0 + tw - 2)
                or (y0 > 0 and y1 <= y0 + 2) or (y0 + th < h and y2 >= y0 + th - 2)
            )
            if not cut:
                out.append(d)
    return out


def enhance_if_dark(image_bgr):
    """Brighten a dark room photo before detection (annotation stays on
    the original).  Dim webcam frames are a common cause of misses."""
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    if float(gray.mean()) >= 95:
        return image_bgr
    lab = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2LAB)
    l, a, b = cv2.split(lab)
    l = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8)).apply(l)
    return cv2.cvtColor(cv2.merge((l, a, b)), cv2.COLOR_LAB2BGR)


# ---------------------------------------------------------------- drawing
_COLORS = {"common": (60, 200, 60), "extra": (40, 160, 255)}  # BGR: green, orange


def draw_detections(image_bgr, detections):
    """Green box = common object (COCO model), orange = extra object
    (World model).  Returns a new annotated BGR image."""
    out = image_bgr.copy()
    h, w = out.shape[:2]
    scale = max(0.4, min(w, h) / 1300.0)
    thickness = max(2, int(round(scale * 3)))
    for d in detections:
        x1, y1, x2, y2 = [int(round(v)) for v in d["box"]]
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(w - 1, x2), min(h - 1, y2)
        color = _COLORS.get(d["source"], (0, 255, 255))
        cv2.rectangle(out, (x1, y1), (x2, y2), color, thickness)
        text = f"{d['label']} {d['conf']:.0%}"
        (tw, th), base = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX,
                                         scale, max(1, thickness - 1))
        ty = y1 - 4
        if ty - th - base < 0:
            ty = y1 + th + base + 4
        # Label screen ke right kinare se bahar na kate.
        tx = max(0, min(x1, w - tw - 8))
        cv2.rectangle(out, (tx, ty - th - base), (tx + tw + 6, ty + base),
                      color, -1)
        cv2.putText(out, text, (tx + 3, ty), cv2.FONT_HERSHEY_SIMPLEX,
                    scale, (0, 0, 0), max(1, thickness - 1), cv2.LINE_AA)
    return out


# ------------------------------------------------------------------- APIs
def detect_image(image_bgr, mode="balanced", extra_classes=None, imgsz=960):
    """Detect objects in one photo.  Returns (detections, annotated_bgr)."""
    cfg = MODES.get(mode, MODES["balanced"])
    work = enhance_if_dark(image_bgr)
    h, w = image_bgr.shape[:2]

    coco = load_coco()
    detections = _predict(coco, work, cfg["coco_conf"], imgsz, "common",
                          allowed=COCO_ROOM_CLASSES,
                          display_names=COCO_DISPLAY_NAMES, tta=cfg["tta"])
    if cfg["tiles"] and min(w, h) >= 500:
        detections += _tile_detections(
            coco, work, cfg["coco_conf"] + 0.04, 832, "common",
            allowed=COCO_ROOM_CLASSES, display_names=COCO_DISPLAY_NAMES)

    world, _ = _world_with_extras(extra_classes)
    detections += _predict(world, work, cfg["world_conf"], imgsz, "extra",
                           tta=cfg["tta"])
    if cfg["world_tiles"] and min(w, h) >= 500:
        detections += _tile_detections(world, work, cfg["world_conf"] + 0.04,
                                       832, "extra")

    # Fixtures (window/curtain/rug/door...) get their own short-list pass;
    # wall/floor/ceiling context prompts are filtered out by `allowed`.
    detections += _predict(load_fixtures(), work, cfg["fixture_conf"], 832,
                           "extra", allowed=set(FIXTURE_CLASSES))

    detections = merge_detections(detections, w, h)
    return detections, draw_detections(image_bgr, detections)


def detect_frame(frame_bgr, coco_conf=0.28, world_conf=0.24, imgsz=640,
                 run_world=True, cached_world=None, extra_classes=None):
    """One webcam frame.

    The COCO model runs every frame (fast, stable labels).  The heavier
    World model runs only every few frames and its boxes are reused in
    between - room objects do not move, and this stops labels flickering
    between frames.  Returns (detections, annotated, world_detections).
    """
    h, w = frame_bgr.shape[:2]
    work = enhance_if_dark(frame_bgr)
    detections = _predict(load_coco(), work, coco_conf, imgsz, "common",
                          allowed=COCO_ROOM_CLASSES,
                          display_names=COCO_DISPLAY_NAMES)
    if run_world:
        world, _ = _world_with_extras(extra_classes)
        world_dets = _predict(world, work, world_conf, imgsz, "extra")
        world_dets += _predict(load_fixtures(), work, 0.18, imgsz, "extra",
                               allowed=set(FIXTURE_CLASSES))
    else:
        world_dets = cached_world or []
    merged = merge_detections(detections + world_dets, w, h)
    return merged, draw_detections(frame_bgr, merged), world_dets
