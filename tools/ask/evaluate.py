"""Scores every downloaded model on the test questions and picks the best combination.

For each embedding model in public/models/ (and each reranker, plus "no reranker") it reports how
often a page that answers the question is in the top results. The brief's bar: 36 of 40 in the top 5.
A Markdown report with every miss goes to tools/.cache/ask/evaluation.md.
"""

from __future__ import annotations

import json
import statistics
from dataclasses import dataclass

from .build import make_index
from .config import ASK_CACHE, TEST_QUESTIONS, load_models
from .onnx_models import Embedder, Reranker
from .search import Index, search

PASS_MARK = 36


@dataclass
class Score:
    embedder: str
    reranker: str
    hits: int
    total: int
    # A right page among the merged candidates (top 20) that the reranker re-sorts. The reranker
    # can only move a page up from here, so this is the ceiling for every reranker.
    pool_hits: int
    mrr: float
    dense_hits: int
    keyword_hits: int
    rerank_ms: float
    misses: list[str]


def load_questions() -> list[dict]:
    return json.loads(TEST_QUESTIONS.read_text())


def _hit_rank(index: Index, ranked: list[int], expected: list[dict]) -> int | None:
    wanted = {(e["doc"], e["page"]) for e in expected}
    for rank, i in enumerate(ranked, start=1):
        p = index.passages[i]
        if (p.doc, p.page) in wanted:
            return rank
    return None


def score(index: Index, embedder: Embedder, reranker: Reranker | None, questions: list[dict]) -> Score:
    k = index.settings.results
    hits = pool_hits = dense_hits = keyword_hits = 0
    rr: list[float] = []
    rerank_ms: list[float] = []
    misses: list[str] = []
    for q in questions:
        res = search(index, embedder, q["question"], reranker)
        rank = _hit_rank(index, res.results, q["expected"])
        hits += rank is not None
        rr.append(1 / rank if rank else 0.0)
        pool_hits += _hit_rank(index, res.fused, q["expected"]) is not None
        dense_hits += _hit_rank(index, [i for i, _ in res.dense[:k]], q["expected"]) is not None
        keyword_hits += _hit_rank(index, [i for i, _ in res.keyword[:k]], q["expected"]) is not None
        rerank_ms.append(res.timings_ms["rerank"])
        if rank is None:
            got = ", ".join(f"{index.passages[i].doc} p{index.passages[i].page}" for i in res.results)
            want = ", ".join(f"{e['doc']} p{e['page']}" for e in q["expected"])
            misses.append(f"{q['id']}: {q['question']}  (expected {want}; got {got})")
    return Score(
        embedder=embedder.spec.id,
        reranker=reranker.spec.id if reranker else "none",
        hits=hits,
        total=len(questions),
        pool_hits=pool_hits,
        mrr=statistics.fmean(rr) if rr else 0.0,
        dense_hits=dense_hits,
        keyword_hits=keyword_hits,
        rerank_ms=statistics.median(rerank_ms) if reranker and rerank_ms else 0.0,
        misses=misses,
    )


def run(only_embedder: str | None = None) -> list[Score]:
    embedders, rerankers, settings = load_models()
    questions = load_questions()
    ready_e = [e for e in embedders if e.available() and (only_embedder in (None, e.id))]
    ready_r = [r for r in rerankers if r.available()]
    for spec in embedders + rerankers:
        if not spec.available():
            extra = f" + {spec.external_data}" if spec.external_data else ""
            print(f"  skipping {spec.id}: no model.onnx + tokenizer.json{extra} in {spec.dir}")
    if not ready_e:
        raise SystemExit("No embedding model found. See docs/ask.md for what to download and where to put it.")

    loaded_rerankers = [Reranker(r) for r in ready_r]
    scores: list[Score] = []
    for spec in ready_e:
        print(f"\n{spec.id}")
        embedder = Embedder(spec)
        index, _ = make_index(embedder, settings)
        for reranker in [None, *loaded_rerankers]:
            s = score(index, embedder, reranker, questions)
            scores.append(s)
            print(
                f"  + {s.reranker:<24} {s.hits}/{s.total} in top {settings.results}   MRR {s.mrr:.3f}"
                f"   ({s.pool_hits}/{s.total} in top {settings.candidates})"
            )

    scores.sort(key=lambda s: (-s.hits, -s.mrr, s.rerank_ms))
    _report(scores, settings.results, settings.candidates)
    return scores


def _report(scores: list[Score], k: int, pool: int) -> None:
    lines = [
        "# Ask retrieval evaluation",
        "",
        f"Hit = a page that answers the question is in the top {k}. Pass mark: {PASS_MARK} of 40.",
        f"In top {pool} = a right page is among the candidates the reranker re-sorts (the most any reranker can reach).",
        "",
        f"| Embedding model | Reranker | Hits (top {k}) | MRR | In top {pool} | Meaning only | Keywords only "
        "| Rerank time (median) |",
        "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for s in scores:
        ok = "✓" if s.hits >= PASS_MARK else "✗"
        lines.append(
            f"| {s.embedder} | {s.reranker} | {s.hits}/{s.total} {ok} | {s.mrr:.3f} | {s.pool_hits}/{s.total} "
            f"| {s.dense_hits}/{s.total} | {s.keyword_hits}/{s.total} | {s.rerank_ms:.0f} ms |"
        )
    best = scores[0]
    lines += ["", f"Best: **{best.embedder}** with reranker **{best.reranker}**.", "", "## Misses", ""]
    for s in scores:
        lines.append(f"### {s.embedder} + {s.reranker}")
        lines += [f"- {m}" for m in s.misses] or ["- none"]
        lines.append("")
    ASK_CACHE.mkdir(parents=True, exist_ok=True)
    out = ASK_CACHE / "evaluation.md"
    out.write_text("\n".join(lines))
    print("\n" + "\n".join(lines[: 7 + len(scores)]))
    print(f"\nBest: {best.embedder} + {best.reranker}. Full report with every miss: {out}")
    print(f"Build it with:  npm run ask:build -- --model {best.embedder} --reranker {best.reranker}")
