"""Optional local-weight adapter for the supplied two-model detector."""
from pathlib import Path
from collections import Counter
from .common import require


class YoloReader:
    def __init__(self):
        folder = Path(__file__).resolve().parents[1] / "models"
        files = [folder / "yolo11m.pt", folder / "yolov8m-worldv2.pt"]
        self.fallback = None
        import importlib.util
        if not all(p.is_file() for p in files) or importlib.util.find_spec("ultralytics") is None:
            from .object_detection import ObjectDetector
            self.fallback = ObjectDetector()
            return
        require(all(p.is_file() for p in files),
                "Add yolo11m.pt and yolov8m-worldv2.pt to the models folder and install the optional YOLO dependencies.")
        from .ultralytics_objects import detector
        detector.COCO_MODEL, detector.WORLD_MODEL = map(str, files)
        self.detector = detector
        detector.load_coco()
        detector.load_world()
        detector.load_fixtures()

    def predict(self, image, cutoff=.38):
        if self.fallback is not None:
            result = self.fallback.predict(image, cutoff)
            result["engine"] = "EfficientDet fallback"
            return result
        import numpy as np
        from .ultralytics_objects.detector import detect_frame
        detections, _, _ = detect_frame(np.ascontiguousarray(image[:, :, ::-1]),
            coco_conf=cutoff, world_conf=cutoff, run_world=True)
        h, w = image.shape[:2]
        items = []
        for d in detections:
            x1,y1,x2,y2 = d["box"]
            items.append(dict(label=d["label"], score=float(d["conf"]),
                box=[x1/w,y1/h,(x2-x1)/w,(y2-y1)/h]))
        return dict(items=items, counts=dict(Counter(x["label"] for x in items)))

    def close(self):
        if self.fallback is not None:
            self.fallback.close()
