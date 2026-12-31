"""Cloudflare Workers AI image generation using the supplied account."""
import base64
import os
import json
import uuid
import urllib.request
import urllib.error
import re
from .common import require, InputError


def generate(prompt, ratio):
    account = os.getenv("CLOUDFLARE_ACCOUNT_ID", "").strip()
    token = os.getenv("CLOUDFLARE_API_TOKEN", "").strip()
    require(re.fullmatch(r"[0-9a-fA-F]{32}", account) and token,
            "Run SETUP_AI_KEYS.bat to configure Cloudflare.")
    model = "@cf/black-forest-labs/flux-2-klein-4b"
    width, height = {"square": (1024,1024), "landscape": (1344,768),
                     "portrait": (768,1344)}[ratio]
    boundary = "Sightline" + uuid.uuid4().hex
    body = b""
    for name, value in (("prompt",prompt),("width",width),("height",height)):
        body += ("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + name +
                 "\"\r\n\r\n" + str(value) + "\r\n").encode()
    body += ("--" + boundary + "--\r\n").encode()
    req = urllib.request.Request(
        "https://api.cloudflare.com/client/v4/accounts/" + account + "/ai/run/" + model,
        data=body, method="POST", headers={"Authorization": "Bearer " + token,
        "Content-Type": "multipart/form-data; boundary=" + boundary})
    from .creative_tools import BlockRedirect
    try:
        opener = urllib.request.build_opener(BlockRedirect())
        with opener.open(req, timeout=175) as response:
            content = response.read(39000001)
            require(len(content) <= 39000000, "Image response too large.")
            content_type = response.headers.get("Content-Type", "").lower()
            if "json" in content_type or content.lstrip().startswith(b"{"):
                data = json.loads(content)
                result = data.get("result", data)
                encoded = result.get("image") if isinstance(result, dict) else None
                require(encoded, "Cloudflare returned no image. Check the model and account allowance.")
                return encoded
            require(content, "Cloudflare returned an empty image.")
            return base64.b64encode(content).decode("ascii")
    except urllib.error.HTTPError as exc:
        raise InputError("Cloudflare returned HTTP " + str(exc.code) +
                         ". Check account ID, token and quota.") from None
    except InputError:
        raise
    except (OSError, ValueError):
        raise InputError("Could not reach Cloudflare or read its response.") from None
