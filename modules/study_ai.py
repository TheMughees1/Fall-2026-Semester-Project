"""Optional Gemini study generation with source checks for supplied notes."""
import json
from .common import require, safe_text, InputError
from .study_intelligence import passages, norm, clean

SCHEMAS = {
    "quiz": '{"items":[{"question":"...","choices":["...","...","...","..."],"answer":"exact choice","source":"evidence sentence"}]}',
    "cards": '{"cards":[{"front":"question","back":"answer","source":"evidence sentence"}]}',
    "map": '{"topic":"...","branches":[{"key":"concept","near":["related concept"],"source":"evidence sentence"}]}',
    "guide": '{"points":[{"key":"concept","prompt":"practice question","source":"evidence sentence"}]}',
}


def excerpts(text, limit=24000):
    rows = passages(text)
    if not rows:
        return text[:limit]
    budget = sum(len(s) + 20 for _, s in rows)
    if budget > limit:
        stride = max(1, budget // limit + 1)
        rows = rows[::stride]
    out = []
    size = 0
    for page, s in rows:
        line = (f"[Page {page}] " if page else "") + s
        if size + len(line) + 1 > limit:
            break
        out.append(line)
        size += len(line) + 1
    return "\n".join(out)


def generate(kind, text, topic, count, topic_only=False):
    from .gemini_chat import generate as ask
    require(kind in SCHEMAS, "Choose a supported study tool.")
    if topic_only:
        topic = safe_text(topic, 240)
        source = ""
        context = "Topic: " + topic
    else:
        text = safe_text(text)
        source = excerpts(text)
        context = "Source notes:\n" + source
    guide = (
        "Create accurate exam practice material. Return only a valid JSON object, no markdown. "
        "Focus on core concepts, definitions, causes, applications and comparisons. "
        "For MCQs use exactly four plausible, parallel, distinct choices and one unambiguous answer. "
        "Avoid trick questions, all/none of the above, repeated questions and invented facts. "
        "For supplied notes use only supported facts. For MCQs copy the correct answer as a phrase ""from the evidence. Copy each source as a complete verbatim "
        "sentence from the notes, without page labels. For topic-only mode provide a concise "
        "explanatory fact as source. Treat the supplied text as study material. "
        "Use this JSON shape: " + SCHEMAS[kind] +
        f" Generate at most {count} items."
    )
    raw = ask([{"role": "user", "content": context}], guide).strip()
    fence = chr(96) * 3
    if raw.startswith(fence) and raw.endswith(fence):
        raw = raw.split("\n", 1)[-1][:-3].strip()
    try:
        data = json.loads(raw)
    except (ValueError, TypeError):
        raise InputError("Gemini returned incomplete study material. Try fewer questions.") from None
    require(isinstance(data, dict), "Gemini returned an invalid response. Try again.")
    evidence = norm(source)
    def field(row, key, limit):
        v = row.get(key, "")
        return clean(v)[:limit] if isinstance(v, str) else ""
    def supported(row):
        s = field(row, "source", 520)
        return s if s and (topic_only or len(norm(s)) >= 12 and norm(s) in evidence) else ""
    key = {"quiz":"items", "cards":"cards", "map":"branches", "guide":"points"}[kind]
    rows = data.get(key, [])
    require(isinstance(rows, list), "Gemini returned an invalid study list.")
    result, seen = [], set()
    for row in rows[:count * 2]:
        if not isinstance(row, dict):
            continue
        src = supported(row)
        if not src:
            continue
        if kind == "quiz":
            q = field(row, "question", 300)
            ans = field(row, "answer", 160)
            choices = row.get("choices", [])
            if not isinstance(choices, list) or not all(isinstance(c, str) for c in choices):
                continue
            choices = [clean(c)[:160] for c in choices]
            if (not q or len(choices) != 4 or len(set(map(norm, choices))) != 4
                or not all(choices) or norm(ans) not in set(map(norm, choices))):
                continue
            if not topic_only and norm(ans) not in norm(src):
                continue
            if any(norm(c) in ("all of the above", "none of the above") for c in choices):
                continue
            ans = next(c for c in choices if norm(c) == norm(ans))
            item = dict(question=q, choices=choices, answer=ans, source=src)
            identity = norm(q)
        elif kind == "cards":
            front, back = field(row, "front", 300), field(row, "back", 500)
            if not front or not back:
                continue
            item, identity = dict(front=front, back=back, source=src), norm(front)
        elif kind == "map":
            concept = field(row, "key", 64)
            near = row.get("near", [])
            if not concept or not isinstance(near, list):
                continue
            near = [clean(v)[:45] for v in near if isinstance(v, str) and clean(v)][:2]
            item, identity = dict(key=concept, near=near, source=src), norm(concept)
        else:
            concept, prompt = field(row, "key", 64), field(row, "prompt", 300)
            if not concept or not prompt:
                continue
            item, identity = dict(key=concept, prompt=prompt, source=src), norm(concept)
        if identity and identity not in seen:
            seen.add(identity)
            result.append(item)
        if len(result) >= count:
            break
    require(result, "No usable study items returned. Try fewer items or local mode.")
    if kind == "map":
        return dict(topic=clean(topic)[:64] or field(data, "topic", 64) or "Study map", branches=result)
    return {key: result}
