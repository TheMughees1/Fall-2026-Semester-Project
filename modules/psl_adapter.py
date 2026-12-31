"""Bridge MediaPipe landmarks to the supplied PSL sequence model."""
from types import SimpleNamespace
import time
from .common import checked_asset
from .psl_data.psl_recognizer import PSLRecognizer, display_label
from .psl_data.detection_utils import HandTracker


def display_hand_label(raw, score):
    # The camera's displayed labels were reversed on this device.
    if raw not in ("Left", "Right") or score < .65:
        return "Unknown"
    return raw


class PSLReader:
    def __init__(self):
        import mediapipe as mp
        self.mp = mp
        v = mp.tasks.vision
        self.hands = v.GestureRecognizer.create_from_options(
            v.GestureRecognizerOptions(
                base_options=mp.tasks.BaseOptions(model_asset_buffer=checked_asset("models/hands.task")),
                num_hands=3, min_hand_detection_confidence=.60,
                min_hand_presence_confidence=.60,
            )
        )
        self.reader = PSLRecognizer()
        self.tracker = HandTracker()
        self.last = 0

    def predict(self, image, cutoff=.48):
        if self.last and time.monotonic() - self.last > 4:
            self.reader.close()
            self.reader = PSLRecognizer()
            self.tracker = HandTracker()
        self.last = time.monotonic()
        result = self.hands.recognize(self.mp.Image(image_format=self.mp.ImageFormat.SRGB, data=image))
        landmarks = result.hand_landmarks or []
        handed = []
        detections = []
        for i, lm in enumerate(landmarks):
            classes = result.handedness[i] if i < len(result.handedness) else []
            c = classes[0] if classes else None
            raw = c.category_name if c else "Unknown"
            score = float(c.score) if c else 0.
            handed.append(SimpleNamespace(classification=[SimpleNamespace(label=raw, score=score)]))
            points = [[p.x, p.y, p.z] for p in lm]
            detections.append(dict(
                hand=display_hand_label(raw, score),
                points=points, score=score, _center=(points[0][0], points[0][1])))
        hands = self.tracker.attach_stable_tracks(detections)
        for hand in hands:
            hand["label"] = hand.pop("hand")
        if len(landmarks) > 2:
            self.reader.reject_multiple()
        else:
            self.reader.update([SimpleNamespace(landmark=x) for x in landmarks], handed)
        label = self.reader.label
        if self.reader.confidence < cutoff and self.reader.confidence != 0:
            label = "Unknown"
        word = display_label(label) if label != "Unknown" else ""
        return dict(points=hands[0]["points"] if hands else [], hands=hands,
                    label=label, word=word, text=word, score=self.reader.confidence,
                    status=self.reader.status, psl=True, result_id=self.reader.last_result)

    def close(self):
        self.hands.close()
        self.reader.close()
