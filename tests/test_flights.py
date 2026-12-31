"""Test the public feed parser and both launchers without external access."""

from unittest import TestCase
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import urlopen, Request
import json
import os
import threading
import time
from pathlib import Path

from modules.flight_tracker import Traffic, normalize, airlabs, InputError
from flight_viewer import Viewer, private

BASE = Path(__file__).resolve().parents[1]


def sample():
    return dict(
        now=1797533000000,
        ac=[
            dict(
                hex="7608f9",
                lat=51.02,
                lon=2.2,
                flight="PIA758 ",
                t="B77L",
                alt_baro=33200,
                track=102.3,
                gs=430,
                seen_pos=3.25,
            ),
            dict(
                hex="A00BC3",
                lat=0,
                lon=0,
                flight="ZERO  ",
                alt_baro="ground",
                gs=0,
                seen=0,
            ),
            dict(hex="aaa111", lat=-95, lon=22, seen=0),
            dict(hex="aaa112", seen=0),
            dict(hex="aaa113", lat=34, lon=23, seen_pos=300),
            dict(hex="aaa114", lat=34, lon=23, seen_pos=1, category="C1"),
        ],
    )


class TestFlightTracker(TestCase):
    def test_observations(self):
        d = normalize(sample())
        self.assertEqual(d["now"], 1797533000)
        self.assertEqual(len(d["items"]), 2)
        a, b = d["items"]
        self.assertEqual(a["call"], "PIA758")
        self.assertEqual(a["at"], 1797532996.75)
        self.assertEqual(a["id"], "7608F9")
        self.assertTrue(b["ground"])
        self.assertEqual(b["lat"], 0)
        self.assertIsNone(b["dir"])
        self.assertEqual(b["alt"], 0)
        self.assertRaises(InputError, normalize, {"states": []})
        data = sample()
        data["ac"].append(dict(data["ac"][0], seen_pos=0.3))
        self.assertEqual(normalize(data)["items"][0]["at"], 1797532999.7)

    def test_validation(self):
        t = Traffic(public_only=True)
        for q in (
            {},
            {"kind": "lookup", "by": "hex", "query": "ABC"},
            {"kind": "lookup", "by": "registration", "query": "/etc/a"},
            {"kind": "area", "lat": float("nan"), "lon": 0},
            {"kind": "area", "lat": 45, "lon": 181},
            {"kind": "area", "lat": 15, "lon": 40, "nm": 251},
            {"kind": "snapshot"},
            {"kind": "airlabs"},
        ):
            self.assertRaises(InputError, t.fetch, q)
        self.assertEqual(
            t.route(dict(kind="lookup", query="pia758"))[1], "/v2/callsign/PIA758"
        )
        self.assertIn("/v3/lat/0.000", t.route(dict(kind="area", lat=0, lon=0))[1])
        self.assertIn(
            "/v2/registration/AP-BGY",
            t.route(dict(kind="lookup", query="AP-BGY", by="registration"))[1],
        )

    def test_cache_and_rate_limit(self):
        t = Traffic()
        with patch("modules.flight_tracker.read_json", return_value=sample()) as call:
            q = {"kind": "area", "lat": 30.44, "lon": 74.1}
            self.assertEqual(t.fetch(q), t.fetch(q))
            self.assertEqual(call.call_count, 1)
        t = Traffic()
        with patch(
            "modules.flight_tracker.read_json",
            side_effect=HTTPError("u", 429, "slow", {"Retry-After": "231"}, None),
        ) as call:
            self.assertEqual(t.fetch(q)["retry"], 231)
            self.assertGreaterEqual(t.fetch(q)["retry"], 230)
            self.assertEqual(call.call_count, 1)

    def test_optional_networks(self):
        with patch.dict(
            os.environ, {"AIRLABS_API_KEY": "TESTONLY", "SIGHTLINE_ADSBFI_FEEDER": "1"}
        ):
            t = Traffic()
            self.assertTrue(t.fetch({"kind": "options"})["airlabs"])
            self.assertFalse(
                Traffic(public_only=True).fetch({"kind": "options"})["airlabs"]
            )
            with patch(
                "modules.flight_tracker.read_json",
                return_value={
                    "response": [dict(hex="abcd00", lat=0, lng=4, api_key="TESTONLY")],
                    "request": {"key": "TESTONLY"},
                },
            ):
                self.assertNotIn("TESTONLY", json.dumps(t.fetch({"kind": "airlabs"})))
            with patch("modules.flight_tracker.read_json", return_value=sample()):
                self.assertEqual(len(t.fetch({"kind": "snapshot"})["items"]), 2)
            self.assertRaises(InputError, airlabs, {"error": "bad key"})

    def test_page_and_airport_assets(self):
        a = json.loads((BASE / "assets" / "airports.json").read_text("utf8"))
        self.assertGreater(len(a), 3900)
        self.assertTrue(
            {"LHE", "KHI", "BHV", "ISB", "LHR", "JFK"} <= set(x[0] for x in a)
        )
        obs = json.loads((BASE / "assets" / "observations.json").read_text("utf8"))
        self.assertGreater(len(obs), 2000)
        self.assertTrue(any(r[1] == "PIA758" and len(r[-1]) >= 3 for r in obs))
        self.assertEqual(len(obs), len(set(v[0] for v in obs)))
        for r in obs:
            self.assertEqual(r[-1], sorted(r[-1]))
            self.assertTrue(
                all(-90 <= p[1] <= 90 and -180 <= p[2] <= 180 for p in r[-1])
            )

    def test_desktop_and_phone_isolation(self):
        self.assertTrue(private("192.168.1.10"))
        self.assertFalse(private("8.8.8.8"))
        for phone in (False, True):
            with Viewer(phone=phone, ip="127.0.0.1") as server:
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    base = "http://" + server.host
                    with urlopen(base + server.path) as r:
                        page = r.read()
                        self.assertIn(server.token.encode(), page)
                        self.assertNotIn(b"__FLIGHT_TOKEN__", page)
                        self.assertEqual(b"data-hub" in page, True)
                        if phone:
                            self.assertNotIn(b"data-img_pets", page)

                    def send(token, op="traffic"):
                        call = Request(
                            base + "/api/" + op,
                            data=b'{"kind":"area","lat":42,"lon":20}',
                            headers={"Origin": base, "X-Sightline": token},
                        )
                        with urlopen(call) as r:
                            return json.load(r)

                    for token, op in [("bad", "traffic"), (server.token, "chat")]:
                        with self.assertRaises(HTTPError) as e:
                            send(token, op)
                        self.assertEqual(e.exception.code, 403)
                    if phone:
                        with self.assertRaises(HTTPError):
                            urlopen(base + "/")
                    with patch(
                        "modules.flight_tracker.read_json", return_value=sample()
                    ):
                        self.assertEqual(len(send(server.token)["items"]), 2)
                finally:
                    server.shutdown()
                    thread.join()
