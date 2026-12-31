import os
import unittest
from unittest.mock import patch
import numpy as np
from modules import research
from modules.api import Studio


class IntegratedAI(unittest.TestCase):
    def test_psl_frame(self):
        studio = Studio()
        try:
            from PIL import Image
            import io
            buf = io.BytesIO()
            Image.new("RGB", (160, 120), "white").save(buf, format="PNG")
            result = studio.frame(buf.getvalue(), "psl", ".48")
            self.assertTrue(result["psl"])
            self.assertEqual(result["word"], "")
            self.assertIn("status", result)
        finally:
            studio.close()

    def test_gemini_consent(self):
        payload = dict(provider="gemini", messages=[dict(role="user", content="Hello")])
        with self.assertRaises(Exception):
            research.reply(payload, None)
        payload["consent"] = True
        with patch("modules.gemini_chat.generate", return_value="Hello back"):
            result = research.reply(payload, None)
        self.assertEqual(result["text"], "Hello back")

    def test_missing_yolo_weights(self):
        from modules.yolo_adapter import YoloReader
        reader = YoloReader()
        try:
            self.assertIsNotNone(reader.fallback)
            result = reader.predict(np.zeros((160, 160, 3), dtype=np.uint8))
            self.assertIn("items", result)
            self.assertEqual(result["engine"], "EfficientDet fallback")
        finally:
            reader.close()
