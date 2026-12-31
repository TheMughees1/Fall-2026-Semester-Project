"""Object vocabulary for AI General Object Detection v2.

IMPORTANT DESIGN CHANGE (why v1 was missing objects AND labelling wrong):
v1 gave YOLO-World ~130 prompts at once, including many near-duplicates
(sofa/couch, mobile phone/smartphone, fan/ceiling fan, remote/remote
control, iron/electric iron...).  Similar prompts compete with each other,
so scores drop (objects missed) and the wrong twin wins (wrong labels).

v2 splits the work three ways:
  * Common objects  -> a normal COCO YOLO11 model, trained directly on
    those classes and far more accurate for them.
  * Other objects   -> YOLO-World with a short, duplicate-free prompt
    list (no synonyms, nothing COCO already covers).
  * Room fixtures   -> a SECOND YOLO-World pass with only fixture prompts
    (window, curtain, rug, door...).  Tested: in the big list a window
    scored 0.11 (missed); in the fixture-only list the same window
    scored 0.30-0.41 (detected).  Big flat background objects need
    their own short list.
"""

# COCO classes that make sense in a room / home.  Vehicles, traffic items
# and sports gear are deliberately left out: in a room they almost always
# appear as wrong detections (a poster, a window view, a shadow).
COCO_ROOM_CLASSES = {
    "person", "dog", "cat", "bird",
    "chair", "couch", "potted plant", "bed", "dining table", "bench",
    "toilet", "sink",
    "tv", "laptop", "mouse", "remote", "keyboard", "cell phone",
    "microwave", "oven", "toaster", "refrigerator",
    "book", "clock", "vase", "scissors", "teddy bear", "hair drier",
    "toothbrush",
    "bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl",
    "banana", "apple", "orange", "sandwich", "broccoli", "carrot",
    "hot dog", "pizza", "donut", "cake",
    "backpack", "umbrella", "handbag", "tie", "suitcase",
    "sports ball", "skateboard",
}

# Friendlier display names for COCO labels.
COCO_DISPLAY_NAMES = {
    "tv": "television",
    "cell phone": "mobile phone",
    "couch": "sofa",
    "dining table": "table",
    "potted plant": "plant",
    "hair drier": "hair dryer",
    "mouse": "computer mouse",
    "remote": "remote control",
}

# Extra room objects that COCO does not know.  One name per object, no
# synonyms, nothing vague like "handle", "paper" or "cable" (vague prompts
# are a major source of wrong boxes).
WORLD_OBJECT_CLASSES = [
    # Furniture COCO does not cover
    "wardrobe", "cabinet", "bookshelf", "desk", "stool", "armchair",
    "drawer unit", "side table", "dressing table",
    # Soft / wall items
    "mirror", "picture frame", "pillow", "cushion", "blanket",
    "mattress", "table lamp", "electric fan",
    # Electronics / accessories
    "headphones", "speaker", "printer", "router", "tablet", "camera",
    "charger", "power bank", "electric iron", "sewing machine",
    "washing machine", "water dispenser", "gaming console",
    # Kitchen / household
    "kettle", "cooking pot", "frying pan", "plate", "trash bin",
    "bucket", "broom", "mop", "towel", "tissue box", "soap dispenser",
    "cardboard box", "basket", "toy", "helmet", "stapler",
    # Personal items
    "shirt", "jacket", "trousers", "dress", "shoe", "sandal",
    "slipper", "hat", "wallet", "belt", "wristwatch", "eyeglasses",
    "sunglasses", "comb", "hairbrush", "hair catcher", "notebook",
    "pen", "pencil", "key",
    # Small fixtures (these work fine in the object list)
    "electrical socket", "door handle",
]

# Big flat room fixtures - separate short prompt list (see docstring).
# "wall", "floor" and "ceiling" are context prompts only: they make the
# real fixture scores higher and are never shown as detections.
FIXTURE_CLASSES = [
    "window", "curtain", "rug", "door", "ceiling fan",
    "air conditioner", "ceiling light",
]
FIXTURE_CONTEXT = ["wall", "floor", "ceiling"]

# Kept for backwards compatibility with v1 imports.
WORLD_CLASSES = WORLD_OBJECT_CLASSES + FIXTURE_CLASSES
DEFAULT_CLASSES = WORLD_CLASSES
