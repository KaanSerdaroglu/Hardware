"""The search pipeline, step for step the same as app/lib/ask/search.ts:

1. Meaning search: the question's vector against every passage's vector, top `candidates`.
2. Keyword search (BM25), top `candidates`.
3. Merge the two rankings with reciprocal rank fusion (RRF): score = Σ 1 / (rrf_k + rank).
4. Optionally rerank the merged top `candidates` with a cross-encoder.
5. Keep the best `results` passages.
Ties always go to the lower passage index, so both languages order results identically.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field

import numpy as np

from . import keywords
from .chunking import Passage
from .config import SearchSettings
from .onnx_models import Embedder, Reranker


@dataclass
class Index:
    passages: list[Passage]
    inputs: list[str]  # what was embedded / keyword-indexed for each passage
    q: np.ndarray  # int8 (passages, dim)
    scales: np.ndarray  # float32 (passages,)
    keyword_index: dict
    settings: SearchSettings


@dataclass
class SearchResult:
    results: list[int]
    dense: list[tuple[int, float]]
    keyword: list[tuple[int, float]]
    fused: list[int]
    rerank_scores: list[float] | None = None
    timings_ms: dict[str, float] = field(default_factory=dict)


def top(scores: np.ndarray, limit: int) -> list[tuple[int, float]]:
    order = sorted(range(len(scores)), key=lambda i: (-float(scores[i]), i))[:limit]
    return [(i, float(scores[i])) for i in order]


def dense_search(index: Index, query_vector: np.ndarray, limit: int) -> list[tuple[int, float]]:
    scores = index.scales * (index.q.astype(np.float32) @ query_vector.astype(np.float32))
    return top(scores, limit)


def fuse(rankings: list[list[tuple[int, float]]], k: int, limit: int) -> list[int]:
    fused: dict[int, float] = {}
    for ranking in rankings:
        for rank, (i, _) in enumerate(ranking, start=1):
            fused[i] = fused.get(i, 0.0) + 1.0 / (k + rank)
    return [i for i, _ in sorted(fused.items(), key=lambda kv: (-kv[1], kv[0]))[:limit]]


def search(index: Index, embedder: Embedder, question: str, reranker: Reranker | None = None) -> SearchResult:
    s = index.settings
    t0 = time.perf_counter()
    qv = embedder.embed_query(question)
    t1 = time.perf_counter()
    dense = dense_search(index, qv, s.candidates)
    kw = keywords.search(index.keyword_index, question, s.candidates)
    fused = fuse([dense, kw], s.rrf_k, s.candidates)
    t2 = time.perf_counter()
    result = SearchResult(results=fused[: s.results], dense=dense, keyword=kw, fused=fused)
    if reranker and fused:
        scores = reranker.score(question, [index.inputs[i] for i in fused])
        order = sorted(range(len(fused)), key=lambda j: (-scores[j], j))
        result.results = [fused[j] for j in order[: s.results]]
        result.rerank_scores = scores
    t3 = time.perf_counter()
    result.timings_ms = {"embed": (t1 - t0) * 1e3, "search": (t2 - t1) * 1e3, "rerank": (t3 - t2) * 1e3}
    return result
