"""Keyword search (BM25). Mirrors app/lib/ask/keywords.ts exactly; the parity check compares them.

Tokens are runs of ASCII letters and digits after lower-casing, so register and pin names such as
"OCR1A", "PB5" or "ADMUX" survive as single tokens. No stemming, so results are easy to reason about.
"""

from __future__ import annotations

import math
import re
import unicodedata
from collections import Counter

_TOKEN = re.compile(r"[a-z0-9]+")

# Small, fixed list: only words that carry no meaning in a question about hardware.
STOPWORDS = frozenset(
    """a an and are as at be been but by can could do does for from had has have how i if in into
    is it its of on or so than that the their then there these this those to was were what when
    where which while who why will with would you your""".split()
)


def tokenize(text: str) -> list[str]:
    text = unicodedata.normalize("NFKC", text).lower()
    return [t for t in _TOKEN.findall(text) if t not in STOPWORDS and (len(t) > 1 or t.isdigit())]


def build(texts: list[str], k1: float, b: float) -> dict:
    """Inverted index: term -> flat [passage, term frequency, passage, term frequency, ...]."""
    postings: dict[str, list[int]] = {}
    lengths: list[int] = []
    for i, text in enumerate(texts):
        counts = Counter(tokenize(text))
        lengths.append(sum(counts.values()))
        for term in sorted(counts):
            postings.setdefault(term, []).extend((i, counts[term]))
    avg = sum(lengths) / max(len(lengths), 1)
    return {
        "k1": k1,
        "b": b,
        "count": len(texts),
        "avgLength": avg,
        "lengths": lengths,
        "terms": dict(sorted(postings.items())),
    }


def search(index: dict, query: str, limit: int) -> list[tuple[int, float]]:
    """Top passages for `query` as (passage, score), best first; ties go to the lower passage index."""
    n, k1, b, avg = index["count"], index["k1"], index["b"], index["avgLength"]
    lengths = index["lengths"]
    scores: dict[int, float] = {}
    for term in dict.fromkeys(tokenize(query)):  # each distinct query term once, in order
        flat = index["terms"].get(term)
        if not flat:
            continue
        df = len(flat) // 2
        idf = math.log(1 + (n - df + 0.5) / (df + 0.5))
        for j in range(0, len(flat), 2):
            p, tf = flat[j], flat[j + 1]
            norm = tf * (k1 + 1) / (tf + k1 * (1 - b + b * lengths[p] / avg))
            scores[p] = scores.get(p, 0.0) + idf * norm
    ranked = sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))
    return ranked[:limit]
