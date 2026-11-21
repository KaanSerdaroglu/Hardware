"""Builds the search index the app loads (public/ask/) for one embedding model.

Embeddings are cached per model in tools/.cache/ask/, keyed by the exact text embedded, so a rebuild
only embeds passages it has not seen (a new datasheet, or chunks whose text changed).
"""

from __future__ import annotations

import hashlib
import json
import sys
import time
from datetime import date

import numpy as np

from . import keywords
from .chunking import Passage, chunk_document, passage_input
from .config import (
    ASK_CACHE,
    CHUNKER_VERSION,
    INDEX_DIR,
    TEXT_CACHE,
    EmbedderSpec,
    RerankerSpec,
    SearchSettings,
    load_page_text,
    load_registry,
    sha256_file,
)
from .onnx_models import Embedder, quantize
from .search import Index


def load_passages() -> tuple[list[Passage], list[str], list[dict]]:
    """Chunks every datasheet in the registry. Fails if extracted text is stale or missing."""
    registry = load_registry()
    titles = {d["id"]: d["title"] for d in registry}
    passages: list[Passage] = []
    docs = []
    for doc in registry:
        cache = json.loads((TEXT_CACHE / f"{doc['id']}.json").read_text()) if (TEXT_CACHE / f"{doc['id']}.json").exists() else None
        if cache is None:
            raise SystemExit(f"No extracted text for {doc['id']}: run `npm run extract:datasheets` first")
        if doc.get("sha256") and cache["sha256"] != doc["sha256"]:
            raise SystemExit(f"Extracted text for {doc['id']} is from a different PDF: rerun `npm run extract:datasheets`")
        passages.extend(chunk_document(doc["id"], load_page_text(doc["id"])))
        docs.append({"id": doc["id"], "title": doc["title"], "sha256": cache["sha256"]})
    inputs = [passage_input(p, titles) for p in passages]
    return passages, inputs, docs


def _key(model_id: str, text: str) -> str:
    return hashlib.sha256(f"{model_id}\n{text}".encode()).hexdigest()


def embed_with_cache(embedder: Embedder, texts: list[str]) -> np.ndarray:
    ASK_CACHE.mkdir(parents=True, exist_ok=True)
    path = ASK_CACHE / f"embeddings-{embedder.spec.id}.npz"
    cache: dict[str, np.ndarray] = {}
    if path.exists():
        data = np.load(path)
        cache = dict(zip(data["keys"].tolist(), data["vectors"]))
    keys = [_key(embedder.spec.id, t) for t in texts]
    todo = [i for i, k in enumerate(keys) if k not in cache]
    if todo:
        started = time.perf_counter()

        def progress(done: int, total: int) -> None:
            rate = done / max(time.perf_counter() - started, 1e-6)
            sys.stderr.write(f"\r  {embedder.spec.id}: {done}/{total} passages ({rate:.1f}/s)   ")

        vectors = embedder.embed([texts[i] for i in todo], progress)
        sys.stderr.write("\n")
        for j, i in enumerate(todo):
            cache[keys[i]] = vectors[j]
        np.savez(path, keys=np.array(list(cache.keys())), vectors=np.vstack(list(cache.values())))
        print(f"  embedded {len(todo)} new passages in {time.perf_counter() - started:.1f} s")
    else:
        print(f"  all {len(texts)} passages already embedded (cache)")
    return np.vstack([cache[k] for k in keys]).astype(np.float32)


def make_index(embedder: Embedder, settings: SearchSettings) -> tuple[Index, list[dict]]:
    passages, inputs, docs = load_passages()
    vectors = embed_with_cache(embedder, inputs)
    q, scales = quantize(vectors)
    kw = keywords.build(inputs, settings.k1, settings.b)
    return Index(passages=passages, inputs=inputs, q=q, scales=scales, keyword_index=kw, settings=settings), docs


def write_index(index: Index, docs: list[dict], embedder: EmbedderSpec, reranker: RerankerSpec | None) -> None:
    INDEX_DIR.mkdir(parents=True, exist_ok=True)
    s = index.settings
    passages = [
        {"id": p.id, "doc": p.doc, "page": p.page, "section": p.section, "text": p.text} for p in index.passages
    ]
    (INDEX_DIR / "passages.json").write_text(json.dumps(passages, ensure_ascii=False, separators=(",", ":")))
    (INDEX_DIR / "keywords.json").write_text(json.dumps(index.keyword_index, separators=(",", ":")))
    with (INDEX_DIR / "vectors.bin").open("wb") as f:
        f.write(index.scales.astype("<f4").tobytes())
        f.write(index.q.astype(np.int8).tobytes())

    def model_entry(spec, extra: dict) -> dict:
        base = f"models/{spec.id}"
        entry = {
            "id": spec.id,
            "source": spec.source,
            "license": spec.license,
            "model": f"{base}/model.onnx",
            "tokenizer": f"{base}/tokenizer.json",
            "tokenizerConfig": f"{base}/tokenizer_config.json",
            "maxTokens": spec.max_tokens,
            "sha256": sha256_file(spec.dir / "model.onnx"),
        }
        if spec.external_data:
            entry["externalData"] = f"{base}/{spec.external_data}"
        entry.update(extra)
        return entry

    manifest = {
        "version": 1,
        "built": date.today().isoformat(),
        "chunkerVersion": CHUNKER_VERSION,
        "passageCount": len(index.passages),
        "dimensions": int(index.q.shape[1]),
        "files": {"passages": "ask/passages.json", "vectors": "ask/vectors.bin", "keywords": "ask/keywords.json"},
        "embedder": model_entry(embedder, {"pooling": embedder.pooling, "queryPrefix": embedder.query_prefix}),
        "reranker": model_entry(reranker, {}) if reranker else None,
        "search": {"candidates": s.candidates, "results": s.results, "rrfK": s.rrf_k},
        "docs": docs,
    }
    (INDEX_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    size = sum(f.stat().st_size for f in INDEX_DIR.iterdir())
    print(f"Wrote {INDEX_DIR.relative_to(INDEX_DIR.parents[1])}/: {len(passages)} passages, {size / 1e6:.1f} MB")
