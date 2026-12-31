import io
import json
import base64
import unittest
from unittest.mock import patch, MagicMock
from PIL import Image
import numpy as np
from modules.api import Studio
from modules.creative_tools import image


class IntegrationFixTests(unittest.TestCase):
    def test_cloudflare_image_response(self):
        buf = io.BytesIO()
        Image.new("RGB", (64, 64), "blue").save(buf, "PNG")
        encoded = base64.b64encode(buf.getvalue()).decode()
        response = io.BytesIO(json.dumps({"result": {"image": encoded}}).encode())
        response.headers = {"Content-Type": "application/json"}
        opener = MagicMock()
        opener.open.return_value = response
        env = {"CLOUDFLARE_ACCOUNT_ID": "0" * 32, "CLOUDFLARE_API_TOKEN": "test"}
        with patch.dict("os.environ", env), patch("urllib.request.build_opener", return_value=opener):
            result = image(dict(provider="cloudflare", prompt="A blue square", ratio="square", consent=True))
        self.assertTrue(base64.b64decode(result["b64"]).startswith(b"\x89PNG"))
        request = opener.open.call_args.args[0]
        self.assertIn(b'name="prompt"', request.data)

    def test_mirrored_psl_coordinates(self):
        studio = Studio()
        model = MagicMock()
        def predict(rgb, cutoff):
            self.assertGreater(int(rgb[0, 0, 0]), int(rgb[0, -1, 0]))
            return {"points": [[.2, .3, 0]], "hands": [{"points": [[.2, .3, 0]], "label": "Left"}]}
        model.predict.side_effect = predict
        studio.models["psl"] = model
        rgb = np.zeros((64, 64, 3), dtype=np.uint8)
        rgb[:, -1] = 255
        buf = io.BytesIO()
        Image.fromarray(rgb).save(buf, "PNG")
        result = studio.frame(buf.getvalue(), "psl", ".48", mirrored=True)
        self.assertAlmostEqual(result["hands"][0]["points"][0][0], .8)
        self.assertAlmostEqual(result["points"][0][0], .8)
        studio.close()
