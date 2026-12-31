"""Gemini chat adapter for the AI Studio conversation format."""
import json
import os
import urllib.request
import urllib.error
from .common import require, InputError


def generate(history, guide):
    key = os.getenv("GEMINI_API_KEY", "").strip()
    require(key, "Start with START_GEMINI.bat to enter your key.")
    model = os.getenv("SIGHTLINE_GEMINI_MODEL", "gemini-flash-lite-latest")
    import re
    require(re.fullmatch(r"[A-Za-z0-9._-]+", model), "Invalid Gemini model name.")
    contents = [dict(role="model" if m["role"] == "assistant" else "user",
                     parts=[dict(text=m["content"])]) for m in history]
    while contents and contents[0]["role"] != "user":
        contents.pop(0)
    body = dict(system_instruction=dict(parts=[dict(text=guide)]), contents=contents)
    req = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
        data=json.dumps(body).encode(), method="POST",
        headers={"Content-Type": "application/json", "x-goog-api-key": key})
    from .creative_tools import BlockRedirect
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), BlockRedirect())
        with opener.open(req, timeout=90) as response:
            data = json.loads(response.read(2000000))
    except urllib.error.HTTPError as exc:
        raise InputError("Gemini returned HTTP " + str(exc.code) + ". Check your key, quota and model.") from None
    except (OSError, ValueError):
        raise InputError("Could not reach Gemini. Check your connection.") from None
    candidates = data.get("candidates") or []
    parts = candidates[0].get("content", {}).get("parts", []) if candidates else []
    return "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
