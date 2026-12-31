"""Formula extraction, source-based Q&A and study card generation."""

import re
from collections import Counter

from .common import require, safe_text

STOP = set(
    """the this that their which with were every have from about through after into when these those also what more some only than would could other they while both during under does can her she his for each process called inside very are you your who between has use used using before first over such most like where there here how not then next being and one two given using because such also them will are its let unit can when may not the but our their these should each and why page""".split()
)
TOKEN = re.compile(r"[^\W_][\w-]{2,}", re.U)


def terms(s):
    return [w for w in TOKEN.findall(s.lower()) if w not in STOP and not w.isnumeric()]


def sentences(s):
    return [
        " ".join(t.split()) for t in re.split(r"(?<=[.!?۔])\s+|\n+", s) if t.strip()
    ]


def stats(text):
    text = safe_text(text)
    return sentences(text), Counter(terms(text))


def extract_formulas(text):
    text = safe_text(text)
    results = []
    seen = set()
    for n, line in enumerate(text.splitlines(), 1):
        for part in re.split(r"(?<=[.!?])\s+|;\s*", line):
            item = part.strip(" •-\\$\t")
            if len(item) > 220 or not re.search(
                r"(?:=|≈|≃|≡|∝|≤|≥|→|⇌|\\frac|\\sum|∫|∑|√)", item
            ):
                continue
            match = re.match(r"^(.{1,62}?)\s*:\s*(.+)$", item)
            desc, formula = (
                match.groups()
                if match and re.search(r"[=≈≡∝≤≥→⇌]|\\frac", match[2])
                else ("", item)
            )
            formula = re.sub(
                r"\\(?:begin|end)\{(?:equation|align)\*?\}", "", formula
            ).strip(" $.")
            if not re.search(r"[a-zA-Z0-9α-ωΑ-Ω]", formula) or formula in seen:
                continue
            seen.add(formula)
            results.append(
                {"name": desc, "formula": formula, "line": n, "source": item}
            )
    return results[:100]


def cards(text, count=16):
    lines, freq = stats(text)
    result = []
    for f in extract_formulas(text):
        lhs = re.split(r"[=≈≡∝≤≥→⇌]", f["formula"])[0]
        name = f["name"] or (
            lhs if len(lhs) < 36 else "the expression on line " + str(f["line"])
        )
        result.append(
            dict(
                front="Write the formula for " + name + ".",
                back=f["formula"],
                source=f["source"],
            )
        )
    for s in lines:
        if len(s.split()) < 4 or len(s) > 350 or re.search(r"[=≈∝→⇌]", s):
            continue
        m = re.match(
            r"(.{2,65}?)\s+(?:is|are|means|refers to|describes)\s+(.+)", s, re.I
        )
        if m:
            front = (
                "What is " + m[1].strip() + "?"
                if not re.search(r"\bare\b", s)
                else "Explain " + m[1].strip() + "."
            )
            back = m[2].strip()
        else:
            candidates = terms(s)
            if not candidates:
                continue
            ans = max(candidates, key=lambda w: freq[w] * 1.4 + min(12, len(w)))
            front = re.sub(
                r"(?<!\w)" + re.escape(ans) + r"(?!\w)", "_______", s, flags=re.I
            )
            back = ans
        result.append({"front": front, "back": back, "source": s})
        if len(result) >= count:
            break
    require(
        result, "Add definitions, equations or longer sentences to make flashcards."
    )
    return result[:count]
