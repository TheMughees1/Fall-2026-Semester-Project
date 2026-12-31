"""Extractive summaries and BM25-ranked PDF passages with exact page numbers."""

import math
import re
from collections import Counter

from .common import require, safe_text
from .study_tools import sentences, terms


def summarize(pages, n=5):
    rows = [
        (p["page"], s)
        for p in pages
        for s in sentences(p["text"])
        if len(s.split()) >= 3
    ]
    require(
        rows, "No readable paragraphs. Run OCR on a scan or choose different pages."
    )
    freq = Counter(w for _, s in rows for w in terms(s))
    selected = []
    seen = set()
    for i in sorted(
        range(len(rows)),
        key=lambda i: (
            sum(freq[w] for w in terms(rows[i][1]))
            / max(1, len(rows[i][1].split())) ** 0.8
        ),
        reverse=True,
    ):
        page, line = rows[i]
        if line.lower() not in seen:
            selected.append(i)
            seen.add(line.lower())
        if len(selected) == n:
            break
    return {
        "passages": [
            {"page": rows[i][0], "text": rows[i][1]} for i in sorted(selected)
        ],
        "keywords": [w for w, _ in freq.most_common(8)],
    }


def stem(s):
    return re.sub(r"(ing|es|s)$", "", s) if len(s) > 5 else s


def answer(pages, question):
    q = safe_text(question, 1200)
    words = set(map(stem, terms(q))) - {
        "explain",
        "tell",
        "define",
        "describe",
        "document",
        "pdf",
        "according",
        "notes",
    }
    if not words or re.search(r"\b(summari[sz]e|summary|overview)\b", q, re.I):
        return summarize(pages, 3)
    rows = []
    df = Counter()
    for page in pages:
        for s in sentences(page["text"]):
            if len(s) < 4:
                continue
            f = Counter(map(stem, terms(s)))
            rows.append((page["page"], s, f))
            df.update(f.keys())
    N = len(rows)
    avg = sum(sum(f.values()) for _, _, f in rows) / max(1, N) or 1
    hits = []
    for page, s, f in rows:
        score = sum(
            math.log(1 + (N - df[w] + 0.5) / (df[w] + 0.5))
            * 2.2
            * f[w]
            / (f[w] + 1.2 * (0.25 + 0.75 * sum(f.values()) / avg))
            for w in words
            if w in f
        )
        if len(s.split()) < 4:
            score *= 0.42
        if re.search(r"\b(is|are|means|describes|refers to)\b", s, re.I):
            score *= 1.35
        if score:
            hits.append((score, page, s))
    hits.sort(key=lambda r: -r[0])
    return {
        "passages": [
            {"page": p, "text": s} for v, p, s in hits[:3] if v >= hits[0][0] * 0.27
        ],
        "message": ""
        if hits
        else "No matching passage found. Try a key term printed in the PDF.",
    }
