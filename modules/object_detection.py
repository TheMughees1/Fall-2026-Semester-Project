"""EfficientDet-Lite0 FP16 with per-frame detections in normalized coordinates."""

from collections import Counter

from .common import checked_asset


class ObjectDetector:
    def __init__(self):
        import mediapipe as mp

        self.mp = mp
        vision = mp.tasks.vision
        self.model = vision.ObjectDetector.create_from_options(
            vision.ObjectDetectorOptions(
                base_options=mp.tasks.BaseOptions(
                    model_asset_buffer=checked_asset("models/objects.tflite")
                ),
                score_threshold=0.15,
                max_results=30,
            )
        )

    def predict(self, image, cutoff=0.38):
        mp = self.mp
        height, width = image.shape[:2]
        predictions = self.model.detect(
            mp.Image(image_format=mp.ImageFormat.SRGB, data=image)
        )
        items = []
        for prediction in predictions.detections:
            category = prediction.categories[0]
            if category.score < cutoff:
                continue
            b = prediction.bounding_box
            items.append(
                {
                    "label": category.category_name,
                    "score": float(category.score),
                    "box": [
                        b.origin_x / width,
                        b.origin_y / height,
                        b.width / width,
                        b.height / height,
                    ],
                }
            )
        return {
            "items": items,
            "counts": dict(Counter(item["label"] for item in items)),
        }

    def close(self):
        self.model.close()
