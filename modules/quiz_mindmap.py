"""Study quiz and map entry points."""
from .study_intelligence import make_quiz, concept_map


def make_mindmap(text, topic="", n=6):
    return concept_map(text, topic, n)
