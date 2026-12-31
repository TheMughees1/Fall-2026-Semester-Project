"""Single-hand static signs and editable command vocabulary. No identity tracking."""

import math
import time

from .common import checked_asset

GESTURES = {
    "Open_Palm": "Hello",
    "Closed_Fist": "Stop",
    "Pointing_Up": "One moment",
    "Thumb_Up": "Yes",
    "Thumb_Down": "No",
    "Victory": "Peace",
    "ILoveYou": "I love you",
}
LINKS = [(0, 1), (0, 5), (5, 9), (9, 13), (13, 17), (0, 17)] + [
    (i, i + 1) for base in (1, 5, 9, 13, 17) for i in range(base, base + 3)
]


class HoldGate:
    """Debounce after a 0.45 second hold and rearm after a clear release."""

    def __init__(self):
        self.last = None
        self.changed = 0
        self.armed = True
        self.accepted = -1.0

    def feed(self, label, t=None):
        t = time.monotonic() if t is None else t
        if label != self.last:
            self.changed = t
            self.last = label
        if not label and t - self.changed >= 0.23:
            self.armed = True
        if (
            self.armed
            and label
            and t - self.changed >= 0.45
            and t - self.accepted >= 0.9
        ):
            self.armed = False
            self.accepted = t
            return label
        return ""


def digit(points):
    """Five ASL numeral handshapes. Rules use normalized finger extension geometry."""
    if len(points) != 21:
        return ""
    distance = lambda i, j: math.dist(points[i][:2], points[j][:2])
    up = [distance(t, 0) > 1.18 * distance(t - 2, 0) for t in (8, 12, 16, 20)]
    thumb = distance(4, 17) > 1.24 * distance(5, 17) and distance(
        4, 5
    ) > 0.56 * distance(5, 17)
    if up == [True, False, False, False] and not thumb:
        return "1"
    if up == [True, True, False, False]:
        return "3" if thumb else "2"
    return ("5" if thumb else "4") if all(up) else ""


class SignRecognizer:
    def __init__(self):
        import mediapipe as mp

        self.mp = mp
        v = mp.tasks.vision
        self.model = v.GestureRecognizer.create_from_options(
            v.GestureRecognizerOptions(
                base_options=mp.tasks.BaseOptions(
                    model_asset_buffer=checked_asset("models/hands.task")
                ),
                num_hands=1,
                min_hand_detection_confidence=0.46,
            )
        )

    def predict(self, image, cutoff=0.48):
        mp = self.mp
        pred = self.model.recognize(
            mp.Image(image_format=mp.ImageFormat.SRGB, data=image)
        )
        points = (
            [[p.x, p.y, p.z] for p in pred.hand_landmarks[0]]
            if pred.hand_landmarks
            else []
        )
        best = pred.gestures[0][0] if pred.gestures and pred.gestures[0] else None
        key = (
            best.category_name
            if best and best.score >= cutoff and best.category_name in GESTURES
            else ""
        )
        return {
            "points": points,
            "label": key,
            "text": GESTURES.get(key, ""),
            "digit": digit(points),
            "score": float(best.score) if key else None,
        }

    def close(self):
        self.model.close()
