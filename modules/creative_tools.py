"""Generative providers are opt-in. The API key is read only in the Python process."""

import base64
import io
import json
import os
import urllib.error
import urllib.request

from PIL import Image

from .common import InputError, require, result, safe_text


class BlockRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise InputError(
            "The AI service returned a redirect. Check the service configuration."
        )


def call(service, body):
    endpoint = {
        "chat": "https://api.openai.com/v1/responses",
        "image": "https://api.openai.com/v1/images/generations",
        "ollama": "http://127.0.0.1:11434/api/chat",
        "diffusion": "http://127.0.0.1:7860/sdapi/v1/txt2img",
    }[service]
    headers = {"Content-Type": "application/json"}
    if service in ("chat", "image"):
        key = os.getenv("OPENAI_API_KEY", "").strip()
        require(
            key,
            "Start the app with START_AI.bat and enter your own API key, or choose a local engine.",
        )
        headers["Authorization"] = "Bearer " + key
    request = urllib.request.Request(
        endpoint, headers=headers, data=json.dumps(body).encode(), method="POST"
    )
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), BlockRedirect()
    )
    try:
        with opener.open(request, timeout=175) as stream:
            data = stream.read(39000001)
            require(
                len(data) <= 39000000, "The image response exceeded the size limit."
            )
            return json.loads(data)
    except urllib.error.HTTPError as e:
        raise InputError(
            {
                401: "The API key was not accepted.",
                429: "The provider reached a billing or rate limit.",
                404: "Model or endpoint not found. Check the provider and selected model.",
                400: "The provider rejected the request. Review the prompt and model settings.",
            }.get(e.code, f"AI provider error {e.code}. Try again later.")
        ) from None
    except (TimeoutError, OSError, ValueError) as e:
        if isinstance(e, InputError):
            raise
        msg = (
            "Start the local model server and check its configuration."
            if service in ("ollama", "diffusion")
            else "Check your internet connection and AI service."
        )
        raise InputError(msg) from None


def chat(payload):
    from .research import reply

    return reply(payload, call)


def image(payload):
    prompt = safe_text(payload.get("prompt", ""), 3500)
    ratio = payload.get("ratio", "square")
    require(ratio in ("square", "landscape", "portrait"), "Choose an image shape.")
    service = payload.get("provider", "diffusion")
    require(service in ("diffusion", "openai", "cloudflare"), "Choose a configured image provider.")
    require(
        service != "openai" or payload.get("consent") is True,
        "Confirm that you want to send this prompt to OpenAI.",
    )
    if service == "cloudflare":
        require(payload.get("consent") is True, "Confirm sending the image prompt to Cloudflare.")
        from .cloudflare_images import generate
        encoded = generate(prompt, ratio)
    elif service == "diffusion":
        w, h = {"square": (512, 512), "landscape": (768, 512), "portrait": (512, 768)}[
            ratio
        ]
        reply = call(
            "diffusion",
            {
                "prompt": prompt,
                "width": w,
                "height": h,
                "steps": 24,
                "batch_size": 1,
                "n_iter": 1,
            },
        )
        encoded = (reply.get("images") or [""])[0]
    else:
        size = {
            "square": "1024x1024",
            "landscape": "1536x1024",
            "portrait": "1024x1536",
        }[ratio]
        reply = call(
            "image",
            {
                "model": os.getenv("SIGHTLINE_IMAGE_MODEL", "gpt-image-2.5-flare"),
                "prompt": prompt,
                "size": size,
                "n": 1,
            },
        )
        encoded = (reply.get("data") or [{}])[0].get("b64_json", "")
    require(encoded, "No image returned. Check the model and prompt.")
    try:
        with Image.open(
            io.BytesIO(base64.b64decode(encoded.split(",")[-1], validate=True))
        ) as im:
            require(im.width * im.height <= 20000000, "AI image too large.")
            out = io.BytesIO()
            im.save(out, "PNG")
    except InputError:
        raise
    except (ValueError, OSError):
        raise InputError("The provider returned an invalid image.") from None
    return result("Sightline-image.png", out.getvalue())
