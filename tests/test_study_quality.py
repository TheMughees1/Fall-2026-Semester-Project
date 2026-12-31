import json
import unittest
from unittest.mock import patch
from modules.api import Studio
from modules.common import InputError
from modules.study_intelligence import passages, facts, make_quiz, flashcards

NOTES = """[[Page 1]]
Photosynthesis is the process by which plants convert light energy into chemical energy.
Chlorophyll is a green pigment that absorbs light.
Stomata are tiny pores that regulate gas exchange in leaves.
Cellular respiration is the process of releasing energy from glucose.
Photosynthesis requires sunlight, water and carbon dioxide.
Cellular respiration releases carbon dioxide.
[[Page 2]]
The heart is a muscular organ that pumps blood
through the body.
The lungs are organs that exchange oxygen and carbon dioxide.
"""


class StudyQuality(unittest.TestCase):
    def test_pdf_wrapping_and_pages(self):
        rows = passages(NOTES)
        self.assertIn((2, "The heart is a muscular organ that pumps blood through the body."), rows)
        self.assertTrue(any(f.subject == "The heart" and f.page == 2 for f in facts(NOTES)))

    def test_grounded_quiz(self):
        quiz = make_quiz(NOTES, 20, 4)
        self.assertGreaterEqual(len(quiz), 5)
        self.assertEqual(len({q["question"] for q in quiz}), len(quiz))
        for q in quiz:
            self.assertIn(q["answer"], q["choices"])
            self.assertEqual(len(set(q["choices"])), len(q["choices"]))
            self.assertGreaterEqual(len(q["choices"]), 2)
            self.assertTrue(q["source"].startswith("Page "))

    def test_study_tools(self):
        studio = Studio()
        self.assertTrue(studio.run("study", dict(kind="cards", text=NOTES))["cards"])
        self.assertTrue(studio.run("study", dict(kind="guide", text=NOTES))["points"])
        self.assertTrue(studio.run("map", dict(text=NOTES))["branches"])
        self.assertTrue(studio.run("study", dict(kind="formula", text="Force: F = m * a"))["formulas"])

    def test_topic_mode(self):
        studio = Studio()
        payload = dict(topic="Grade 10 biology", topicOnly=True, count=1)
        with self.assertRaises(InputError):
            studio.run("quiz", payload)
        reply = {"items": [{"question": "What absorbs light in leaves?",
                 "choices": ["Chlorophyll", "Starch", "Water", "Cellulose"],
                 "answer": "Chlorophyll", "source": "Chlorophyll absorbs light."}]}
        with patch("modules.gemini_chat.generate", return_value=json.dumps(reply)):
            result = studio.run("quiz", dict(payload, consent=True))
        self.assertEqual(result["items"][0]["answer"], "Chlorophyll")

    def test_ai_rejects_unsupported_evidence(self):
        studio = Studio()
        reply = {"items": [{"question": "What is the moon made of?",
                  "choices": ["A", "B", "C", "D"], "answer": "A",
                  "source": "This sentence is not in the supplied notes."}]}
        with patch("modules.gemini_chat.generate", return_value=json.dumps(reply)):
            with self.assertRaises(InputError):
                studio.run("quiz", dict(text=NOTES, useAI=True, consent=True))
