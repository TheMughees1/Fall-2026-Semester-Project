import unittest
from modules.psl_adapter import display_hand_label


class HandLabels(unittest.TestCase):
    def test_display_labels(self):
        self.assertEqual(display_hand_label("Left", .9), "Left")
        self.assertEqual(display_hand_label("Right", .9), "Right")
        self.assertEqual(display_hand_label("Left", .3), "Unknown")
