from unittest import TestCase
from unittest.mock import patch
from modules import creative_tools as ai
from modules.common import InputError


class ChatTests(TestCase):
    def setUp(self):
        self.p = dict(
            provider="openai",
            mode="research",
            consent=True,
            language="roman",
            messages=[
                dict(role="user", content="First"),
                dict(role="assistant", content="Example"),
                dict(role="user", content="Explain"),
            ],
        )
        self.reply = dict(
            output=[
                dict(type="web_search_call", status="completed"),
                dict(
                    content=[
                        dict(
                            type="output_text",
                            text="Hello.",
                            annotations=[
                                dict(
                                    type="url_citation",
                                    url="https://example.com/info",
                                    title="Link",
                                    end_index=6,
                                )
                            ],
                        )
                    ]
                ),
            ]
        )

    def test_research(self):
        with patch.object(ai, "call", return_value=self.reply) as call:
            result = ai.chat(self.p)
            body = call.call_args.args[1]
            self.assertEqual(body["input"], self.p["messages"])
            self.assertEqual(body["tools"][0]["type"], "web_search")
            self.assertIn("Roman Urdu", body["instructions"])
            self.assertFalse(body["store"])
            self.assertEqual(result["text"], "Hello. 〔1〕")
            self.assertEqual(result["sources"][0]["title"], "Link")

    def test_no_unverified_answer(self):
        with patch.object(ai, "call", return_value=self.reply):
            self.reply["output"][0]["status"] = "failed"
            with self.assertRaises(InputError):
                ai.chat(self.p)
            self.reply["output"][0]["status"] = "completed"
            self.reply["output"][1]["content"][0]["annotations"][0]["url"] = (
                "javascript:bad()"
            )
            with self.assertRaises(InputError):
                ai.chat(self.p)

    def test_think(self):
        with patch.object(
            ai,
            "call",
            return_value=dict(
                output=[dict(content=[dict(type="output_text", text="OK")])]
            ),
        ) as call:
            self.assertEqual(ai.chat(dict(self.p, mode="think"))["text"], "OK")
            body = call.call_args.args[1]
            self.assertNotIn("tools", body)
            self.assertEqual(body["reasoning"]["effort"], "medium")

    def test_topic_privacy(self):
        with patch(
            "modules.research.fetch",
            return_value={
                "query": {"pages": [dict(pageid=2, title="Title", extract="Text")]}
            },
        ) as get:
            with self.assertRaises(InputError):
                ai.chat(dict(self.p, provider="wiki"))
            get.assert_not_called()
            with patch.object(
                ai, "call", return_value=dict(message=dict(content="Answer"))
            ):
                res = ai.chat(
                    dict(
                        self.p,
                        provider="ollama",
                        lookupConsent=True,
                        topic="Private energy",
                    )
                )
                self.assertEqual(res["text"], "Answer")
                self.assertIn("Private+energy", get.call_args.args[0])
                self.assertNotIn("First", get.call_args.args[0])

    def test_key_is_never_exposed(self):
        with (
            patch("modules.research.models", return_value=["model"]),
            patch.dict("os.environ", {"OPENAI_API_KEY": "secret"}),
        ):
            self.assertEqual(
                ai.chat({"provider": "status"}), {"openai": True, "gemini": False, "models": ["model"]}
            )
