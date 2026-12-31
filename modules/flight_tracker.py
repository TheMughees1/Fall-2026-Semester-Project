"""Live traffic for Sightline. Only fixed provider origins are contacted.

The world overview collects one limited public region at a time. The optional
whole-network modes never infer coverage from the number of visible markers.
All timestamps use UTC Unix seconds. Speeds in knots, heights in feet.
"""

import gzip
import json
import math
import os
import re
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, build_opener, HTTPRedirectHandler

from .common import InputError, require

BASE = "https://opendata.adsb.fi/api"
AIRLABS = "https://airlabs.co/api/v9/flights"
MAX_RESPONSE = 27 * 1024 * 1024


def number(value, lo=-1e10, hi=1e10):
    if type(value) in (int, float) and math.isfinite(value) and lo <= value <= hi:
        return value
    return None


def text(value, limit=32):
    return " ".join(value.split())[:limit] if isinstance(value, str) else ""


def readsb_record(raw, stamp):
    """Discard messages with no measured position, stale tracks and invalid data."""
    if not isinstance(raw, dict):
        return
    lat, lon = number(raw.get("lat"), -90, 90), number(raw.get("lon"), -180, 180)
    ident = text(raw.get("hex"), 10).upper()
    if lat is None or lon is None or not re.fullmatch(r"~?[0-9A-F]{6}", ident):
        return
    if (
        raw.get("category") in ("C1", "C2", "C3", "C4", "C5")
        or raw.get("type") == "other"
    ):
        return
    age = number(raw.get("seen_pos", raw.get("seen")), 0, 180)
    if age is None:
        return
    ground = raw.get("alt_baro") == "ground"
    track = number(raw.get("track"), 0, 360)
    if track is None:
        track = number(raw.get("true_heading"), 0, 360)
    return {
        "id": ident,
        "call": text(raw.get("flight"), 12),
        "reg": text(raw.get("r"), 16),
        "type": text(raw.get("t"), 10),
        "name": text(raw.get("desc"), 65),
        "lat": lat,
        "lon": lon,
        "ground": ground,
        "alt": 0
        if ground
        else number(raw.get("alt_baro", raw.get("alt_geom")), -2000, 100000),
        "gs": number(raw.get("gs"), 0, 1800),
        "dir": track,
        "vs": number(raw.get("baro_rate", raw.get("geom_rate")), -25000, 25000),
        "at": round(stamp - age, 2),
        "squawk": text(raw.get("squawk"), 4),
    }


def normalize(data):
    require(isinstance(data, dict), "Unrecognized flight data.")
    aircraft = data.get("ac", data.get("aircraft"))
    stamp = number(data.get("now"), 1e9, 1e14)
    require(
        stamp and isinstance(aircraft, list),
        "The receiver network did not return aircraft data.",
    )
    if stamp > 1e11:
        stamp /= 1000
    unique = {}
    for a in aircraft:
        p = readsb_record(a, stamp)
        if p and (p["id"] not in unique or unique[p["id"]]["at"] < p["at"]):
            unique[p["id"]] = p
    return {"now": stamp, "items": list(unique.values())}


def airlabs(data):
    records = data.get("response") if isinstance(data, dict) else None
    require(
        isinstance(records, list),
        "AirLabs could not return flights. Check account limits and API access.",
    )
    # Whitelist output fields. The provider request metadata may contain the key.
    fields = (
        "hex",
        "lat",
        "lng",
        "flight_icao",
        "flight_iata",
        "reg_number",
        "aircraft_icao",
        "dep_iata",
        "arr_iata",
        "dep_icao",
        "arr_icao",
        "status",
        "speed",
        "alt",
        "dir",
        "updated",
        "squawk",
    )
    return {
        "now": time.time(),
        "airlabs": [
            {k: r[k] for k in fields if k in r and type(r[k]) in (float, int, str)}
            for r in records
            if isinstance(r, dict)
        ],
    }


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise InputError("The data provider changed its endpoint. Try again later.")


def read_json(url):
    req = Request(
        url,
        headers={
            "User-Agent": "Sightline/5.0 (personal university project)",
            "Accept": "application/json",
            "Accept-Encoding": "gzip",
        },
    )
    with build_opener(NoRedirect()).open(req, timeout=13) as response:
        stream = response
        if response.headers.get("Content-Encoding", "").lower() == "gzip":
            stream = gzip.GzipFile(fileobj=response)
        buf = stream.read(MAX_RESPONSE + 1)
        require(0 < len(buf) <= MAX_RESPONSE, "Unexpected provider response size.")
        return json.loads(buf)


class Traffic:
    """Single rate limiter and a short in-memory cache for all tabs of this app."""

    def __init__(self, public_only=False):
        self.lock = threading.Lock()
        self.cache = {}
        self.next = {}
        self.key = "" if public_only else os.environ.get("AIRLABS_API_KEY", "").strip()
        self.feeder = (
            not public_only and os.environ.get("SIGHTLINE_ADSBFI_FEEDER") == "1"
        )

    def route(self, body):
        kind = body.get("kind")
        if kind == "area":
            lat = number(body.get("lat"), -90, 90)
            lon = number(body.get("lon"), -180, 180)
            radius = body.get("nm", 230)
            require(
                lat is not None
                and lon is not None
                and type(radius) == int
                and 10 <= radius <= 250,
                "Pick a valid center and a radius of 10–250 nautical miles.",
            )
            return "fi", f"/v3/lat/{lat:.3f}/lon/{lon:.3f}/dist/{radius}", 7
        if kind == "lookup":
            key = body.get("by", "callsign")
            q = body.get("query", "")
            require(isinstance(q, str) and len(q) <= 14, "Invalid flight identifier.")
            q = q.upper().strip()
            tests = {
                "callsign": r"[A-Z0-9]{2,8}",
                "registration": r"[A-Z0-9-]{2,12}",
                "hex": r"[0-9A-F]{6}",
            }
            require(
                key in tests and re.fullmatch(tests[key], q),
                "Enter a callsign, registration or six-character hex address.",
            )
            return "fi", f"/v2/{key}/{quote(q, safe='')}", 8
        if kind == "snapshot":
            require(
                self.feeder,
                "Full network snapshot requires an eligible adsb.fi receiver.",
            )
            return "fi", "/v2/snapshot", 34
        if kind == "airlabs":
            require(self.key, "Start with an AirLabs key to enable this global feed.")
            return "al", "/flights", 63
        raise InputError("Unknown traffic request.")

    def fetch(self, body):
        require(isinstance(body, dict), "Invalid flight request.")
        if body.get("kind") == "options":
            return {"airlabs": bool(self.key), "feeder": self.feeder}
        provider, path, ttl = self.route(body)
        with self.lock:
            now = time.monotonic()
            self.cache = {k: v for k, v in self.cache.items() if v[0] > now}
            if path in self.cache:
                return self.cache[path][1]
            delay = self.next.get(provider, 0) - now
            if delay > 1.5:
                return {
                    "retry": math.ceil(delay),
                    "reason": "Provider cooldown. Waiting before the next request.",
                }
            if delay > 0:
                time.sleep(delay)
            addr = (
                BASE + path
                if provider == "fi"
                else AIRLABS + "?" + urlencode({"api_key": self.key})
            )
            self.next[provider] = time.monotonic() + (1.32 if provider == "fi" else 63)
            if path == "/v2/snapshot":
                self.next[provider] = time.monotonic() + 34
            try:
                data = read_json(addr)
                output = normalize(data) if provider == "fi" else airlabs(data)
            except HTTPError as e:
                header = e.headers.get("Retry-After", "")
                pause = (
                    max(65, int(header))
                    if header.isnumeric() and len(header) < 9
                    else 80
                )
                if e.code in (429, 401, 403):
                    self.next[provider] = time.monotonic() + pause
                if e.code == 429:
                    return {
                        "retry": pause,
                        "reason": "The provider has reached its request limit.",
                    }
                if e.code in (401, 403):
                    raise InputError(
                        "This network or account cannot access the selected feed. Try a different source."
                    ) from None
                raise InputError(f"Flight provider returned HTTP {e.code}.") from None
            except (OSError, TimeoutError, URLError, ValueError, EOFError) as exc:
                if isinstance(exc, InputError):
                    raise
                raise InputError(
                    "Flight connection unavailable. Check internet access or open Replay."
                ) from None
            if len(self.cache) >= 32:
                self.cache.pop(next(iter(self.cache)))
            self.cache[path] = (time.monotonic() + ttl, output)
            return output
