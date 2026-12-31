"""Source-grounded study facts and question construction."""
from dataclasses import dataclass
from collections import Counter
import hashlib
import random
import re

from .common import require, safe_text


def clean(s):
    return " ".join(s.split()).strip()


def norm(s):
    return re.sub(r"[^\w]+", " ", s.casefold()).strip()


def passages(text):
    """Join PDF line wraps while preserving page and list boundaries."""
    text = safe_text(text).replace("\r", "")
    page = None
    pending = ""
    result = []

    def flush():
        nonlocal pending
        for part in re.split(r"(?<=[.!?۔])\s+(?=[A-Z0-9\u0600-\u06ff])", pending):
            part = clean(part)
            if 12 <= len(part) <= 520 and len(part.split()) >= 4:
                result.append((page, part))
        pending = ""

    for line in text.splitlines():
        line = line.strip()
        marker = re.fullmatch(r"\[\[Page (\d+)\]\]", line, re.I)
        if marker:
            flush()
            page = int(marker[1])
            continue
        if not line:
            flush()
            continue
        bullet = re.match(r"^(?:[•●▪*-]|\d+[.)])\s+", line)
        if bullet:
            flush()
            line = line[bullet.end():]
        if pending and re.search(r"[.!?۔]$", pending):
            flush()
        if (pending and len(pending.split()) <= 5 and line[:1].isupper()
                and re.search(r"\b(?:is|are|means|refers to|requires|causes|produces)\b", line, re.I)
                and not re.search(r"[,:;]$", pending)):
            # PDF headings and isolated page numbers often have no punctuation.
            pending = ""
        pending = clean(pending + " " + line)
        if re.search(r"[.!?۔]$", pending):
            flush()
    flush()
    return result


@dataclass
class Fact:
    subject: str
    relation: str
    value: str
    source: str
    page: int | None
    kind: str

    @property
    def evidence(self):
        return ("Page " + str(self.page) + " · " if self.page else "") + self.source


DEF = re.compile(r"^(.{2,85}?)\s+(?:is defined as|are defined as|refers to|refer to|means|mean|is|are)\s+(.+)$", re.I)
VERBS = {
    "causes": "cause", "produces": "produce", "releases": "release",
    "absorbs": "absorb", "requires": "require", "contains": "contain",
    "stores": "store", "transports": "transport", "controls": "control",
    "regulates": "regulate", "protects": "protect", "uses": "use",
    "consumes": "consume", "converts": "convert", "increases": "increase",
    "opposes": "oppose", "decreases": "decrease", "provides": "provide", "includes": "include",
    "caused": "cause", "produce": "produce", "require": "require",
    "contain": "contain", "release": "release", "absorb": "absorb",
    "use": "use", "consume": "consume", "store": "store",
    "transport": "transport", "control": "control", "regulate": "regulate",
}
ACT = re.compile(r"^(.{2,85}?)\s+(" + "|".join(VERBS) + r")\s+(.+)$", re.I)
CAUSE = re.compile(r"^(.{2,85}?)\s+(?:leads to|results in|causes)\s+(.+)$", re.I)
LOC = re.compile(r"^(.{2,85}?)\s+(?:occurs in|occur in|takes place in|is located in)\s+(.+)$", re.I)


def suitable_subject(s):
    return (2 <= len(s) <= 85 and len(s.split()) <= 10
            and not re.search(r"[=:/;!?]|\b(?:it|they|this|these|there|which|because|and then)\b", s, re.I))


def facts(text):
    out, seen = [], set()
    for page, sentence in passages(text):
        s = re.sub(r"^[A-Z][A-Z\s]{2,}:\s*", "", sentence).rstrip(".!?۔ ")
        if "=" in s or len(s.split()) > 55:
            continue
        m = LOC.match(s)
        if m:
            subject, value = m.groups()
            relation, kind = "occur", "location"
        else:
            m = CAUSE.match(s)
            if m:
                subject, value = m.groups()
                relation, kind = "cause", "cause"
            else:
                m = DEF.match(s)
                if m:
                    subject, value = m.groups()
                    relation, kind = "define", "definition"
                else:
                    m = ACT.match(s)
                    if not m:
                        continue
                    subject, verb, value = m.groups()
                    relation, kind = VERBS[verb.lower()], "action"
        subject, value = clean(subject), clean(value)
        if not suitable_subject(subject) or not 2 <= len(value) <= 200:
            continue
        if len(value.split()) > 28 or re.search(r"\b(?:not|never|except)\b", value, re.I):
            continue
        key = (norm(subject), relation, norm(value))
        if key in seen:
            continue
        seen.add(key)
        out.append(Fact(subject, relation, value, sentence, page, kind))
    return out


def unique(values, exclude=()):
    used = {norm(v) for v in exclude}
    result = []
    for v in values:
        k = norm(v)
        if not k or k in used:
            continue
        if any(k in x or x in k for x in used if len(x) > 4 and len(k) > 4):
            continue
        used.add(k)
        result.append(v)
    return result


def object_pool(fs):
    values = []
    for f in fs:
        values.append(f.subject)
        if f.kind != "definition":
            v = re.split(r"[,;] |\s+(?:during|when|because|which|that)\s+", f.value)[0]
            if 1 <= len(v.split()) <= 7 and not re.search(r"\b(?:by|for|to|in|from)\b", v, re.I):
                values.append(v)
    return unique(values)


def concept_terms(fs):
    terms = []
    for f in fs:
        if f.kind != "definition":
            continue
        for part in re.split(r"\b(?:divided by|of|by|and|into|from|between|through|with)\b|[,;]", f.value, flags=re.I):
            part = re.sub(r"^(?:the|a|an)\s+", "", clean(part), flags=re.I)
            if (1 <= len(part.split()) <= 4 and len(part) >= 3
                and norm(part) not in {"product", "process", "type", "form", "amount", "study"}
                and not re.search(r"\b(?:that|which|where|is|are|can|will)\b", part, re.I)):
                terms.append(part)
    return unique(terms)


def question(f):
    if f.kind == "definition":
        return "Which term matches this definition? " + f.value, f.subject
    if f.kind == "location":
        return "Where does " + f.subject + " occur?", f.value
    if f.kind == "cause":
        plural = f.subject.lower().endswith("s") and not f.subject.lower().endswith(("ss", "is", "us"))
        return "According to the notes, what " + ("do " if plural else "does ") + f.subject + " cause?", f.value
    plural = f.subject.lower().endswith("s") and not f.subject.lower().endswith(("ss", "is", "us"))
    auxiliary = "do" if plural else "does"
    return "According to the notes, what " + auxiliary + " " + f.subject + " " + f.relation + "?", f.value


def priority(f):
    score = {"definition": 4, "cause": 4, "location": 3, "action": 2}[f.kind]
    if re.search(r"\b(?:important|process|function|energy|because|principle|role|law)\b", f.source, re.I):
        score += 1
    return score


def make_quiz(text, n=8, seed=0):
    fs = facts(text)
    require(fs, "No clear factual statements found. Add complete sentences or use Gemini mode.")
    pool = object_pool(fs)
    rng = random.Random(str(seed) + hashlib.sha256(text.encode()).hexdigest())
    ordered = sorted(enumerate(fs), key=lambda x: (-priority(x[1]), x[0]))
    items, used_questions, used_sources = [], set(), set()
    for _, f in ordered:
        q, answer = question(f)
        if f.kind == "definition":
            candidates = [x.subject for x in fs] + concept_terms(fs)
            excluded = [answer, f.value]
        else:
            same_relation = [x.value for x in fs if x.kind == f.kind and x.relation == f.relation]
            candidates = unique(same_relation, [answer, f.subject])
            excluded = [answer, f.subject]
            if len(candidates) < 3:
                # Ask for the subject when the passage has too few comparable
                # objects. This keeps all choices as concepts from the notes.
                match = re.search(re.escape(f.subject), f.source, re.I)
                if not match:
                    continue
                statement = f.source[:match.start()] + "_____" + f.source[match.end():]
                q = "Which term completes the statement? " + statement
                answer = f.subject
                candidates = [x.subject for x in fs]
                excluded = [answer, f.value] + [
                    x.subject for x in fs if x.relation == f.relation
                    and norm(x.value) == norm(f.value)
                ]
        if norm(q) in used_questions or norm(f.source) in used_sources:
            continue
        distractors = unique(candidates, excluded)
        distractors = [v for v in distractors if 1 <= len(v.split()) <= 12
                       and norm(v) not in norm(q) and norm(q) not in norm(v)]
        if not distractors:
            continue
        choices = [answer] + distractors[:3]
        rng.shuffle(choices)
        items.append(dict(question=q, choices=choices, answer=answer, source=f.evidence))
        used_questions.add(norm(q))
        used_sources.add(norm(f.source))
        if len(items) >= n:
            break
    require(items, "Not enough distinct facts for choices. Add more notes or use Gemini mode.")
    return items


def flashcards(text, count=8):
    fs = sorted(facts(text), key=priority, reverse=True)
    cards, seen = [], set()
    for f in fs:
        front, back = question(f)
        if f.kind == "definition":
            plural = re.search(re.escape(f.subject) + r"\s+(?:are|refer to|mean)\b", f.source, re.I)
            front, back = ("What are " if plural else "What is ") + f.subject + "?", f.value
        key = norm(front)
        if key in seen:
            continue
        seen.add(key)
        cards.append(dict(front=front, back=back, source=f.evidence))
        if len(cards) >= count:
            break
    return cards


def concept_map(text, topic="", count=6):
    fs = sorted(facts(text), key=priority, reverse=True)
    require(fs, "Add clear statements to build a concept map.")
    branches, seen = [], set()
    for f in fs:
        if norm(f.subject) in seen or norm(f.subject) == norm(topic):
            continue
        seen.add(norm(f.subject))
        branches.append(dict(key=f.subject, near=[f.value[:45]], source=f.evidence))
        if len(branches) >= count:
            break
    require(branches, "Add more distinct concepts to build a map.")
    return dict(topic=clean(topic)[:64] or fs[0].subject[:64], branches=branches)


def revision_guide(text, count=8):
    fs = sorted(facts(text), key=priority, reverse=True)
    require(fs, "Add complete factual sentences to create a revision guide.")
    rows, seen = [], set()
    for f in fs:
        if norm(f.source) in seen:
            continue
        seen.add(norm(f.source))
        prompt, _ = question(f)
        rows.append(dict(key=f.subject, prompt=prompt, source=f.evidence))
        if len(rows) >= count:
            break
    return dict(points=rows)
