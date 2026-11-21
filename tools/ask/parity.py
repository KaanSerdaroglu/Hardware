"""Writes the reference results the TypeScript parity test compares against.

For each test question it records what Python computes with the built index (public/ask/): the
question's token ids and vector, the keyword and meaning rankings, the merged list, the reranker's
input ids and scores, and the final results. tests/unit/ask-parity.test.ts recomputes all of it with
the browser code and fails if anything drifts.
"""

from __future__ import annotations

import json

import numpy as np

from . import keywords
from .config import ASK_CACHE, INDEX_DIR, load_models
from .evaluate import load_questions
from .onnx_models import Embedder, Reranker
from .search import Index, search

OUT = ASK_CACHE / "parity.json"


def load_built_index() -> tuple[Index, dict]:
    from .chunking import Passage

    manifest = json.loads((INDEX_DIR / "manifest.json").read_text())
    _, _, settings = load_models()
    passages = [Passage(**p) for p in json.loads((INDEX_DIR / "passages.json").read_text())]
    raw = (INDEX_DIR / "vectors.bin").read_bytes()
    n, dim = manifest["passageCount"], manifest["dimensions"]
    scales = np.frombuffer(raw[: 4 * n], dtype="<f4")
    q = np.frombuffer(raw[4 * n :], dtype=np.int8).reshape(n, dim)
    titles = {d["id"]: d["title"] for d in manifest["docs"]}
    from .chunking import passage_input

    inputs = [passage_input(p, titles) for p in passages]
    kw = json.loads((INDEX_DIR / "keywords.json").read_text())
    return Index(passages=passages, inputs=inputs, q=q, scales=scales, keyword_index=kw, settings=settings), manifest


def run() -> None:
    if not (INDEX_DIR / "manifest.json").exists():
        raise SystemExit("No index yet: run `npm run ask:build -- --model <id>` first")
    index, manifest = load_built_index()
    embedders, rerankers, _ = load_models()
    embedder = Embedder(next(e for e in embedders if e.id == manifest["embedder"]["id"]))
    reranker = None
    if manifest["reranker"]:
        reranker = Reranker(next(r for r in rerankers if r.id == manifest["reranker"]["id"]))

    cases = []
    for q in load_questions():
        question = q["question"]
        ids, _ = embedder.encode_ids(embedder.spec.query_prefix + question)
        res = search(index, embedder, question, reranker)
        case = {
            "question": question,
            "keywordTokens": keywords.tokenize(question),
            "queryIds": ids,
            "queryVector": [round(float(x), 6) for x in embedder.embed_query(question)],
            "dense": [[i, round(s, 6)] for i, s in res.dense],
            "keyword": [[i, round(s, 6)] for i, s in res.keyword],
            "fused": res.fused,
            "results": res.results,
        }
        if reranker and res.fused:
            first = index.inputs[res.fused[0]]
            case["rerankPairIds"] = reranker.encode_pair(question, first)[0]
            case["rerankScores"] = [round(s, 5) for s in res.rerank_scores or []]
        cases.append(case)
    ASK_CACHE.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"embedder": embedder.spec.id, "reranker": reranker.spec.id if reranker else None, "cases": cases}))
    print(f"Wrote {OUT} ({len(cases)} questions). Now run: npm run test -- ask-parity")
