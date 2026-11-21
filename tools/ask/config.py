"""Paths and settings shared by every step of the Ask pipeline.

Run everything from the repository root, for example:  python3 -m tools.ask build
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

REGISTRY = ROOT / "content" / "datasheets" / "registry.json"
TEST_QUESTIONS = ROOT / "content" / "ask" / "test-questions.json"
MODELS_JSON = ROOT / "tools" / "ask" / "models.json"

# Model files you download go here: public/models/<model id>/{model.onnx, tokenizer.json, tokenizer_config.json}
MODELS_DIR = ROOT / "public" / "models"
# What the app loads at runtime.
INDEX_DIR = ROOT / "public" / "ask"
# Not committed: extracted page text (npm run extract:datasheets), embedding cache, reports.
TEXT_CACHE = ROOT / "tools" / ".cache" / "datasheets"
ASK_CACHE = ROOT / "tools" / ".cache" / "ask"

# Bump when the chunking rules change, so cached embeddings and the index are rebuilt.
CHUNKER_VERSION = 1


def _files_present(model_dir: Path, external_data: str | None) -> bool:
    needed = ["model.onnx", "tokenizer.json"] + ([external_data] if external_data else [])
    return all((model_dir / name).exists() for name in needed)


@dataclass(frozen=True)
class EmbedderSpec:
    id: str
    source: str
    license: str
    # "cls" or "mean": pool the token vectors here. "model": the model pools itself and returns a
    # finished `sentence_embedding` output (e.g. when it has an extra layer after pooling).
    pooling: str
    query_prefix: str
    max_tokens: int
    # Name of the weights file a model.onnx keeps beside it, exactly as the graph refers to it.
    external_data: str | None = None

    @property
    def dir(self) -> Path:
        return MODELS_DIR / self.id

    def available(self) -> bool:
        return _files_present(self.dir, self.external_data)


@dataclass(frozen=True)
class RerankerSpec:
    id: str
    source: str
    license: str
    max_tokens: int
    external_data: str | None = None

    @property
    def dir(self) -> Path:
        return MODELS_DIR / self.id

    def available(self) -> bool:
        return _files_present(self.dir, self.external_data)


@dataclass(frozen=True)
class SearchSettings:
    candidates: int
    results: int
    rrf_k: int
    k1: float
    b: float


def load_models() -> tuple[list[EmbedderSpec], list[RerankerSpec], SearchSettings]:
    raw = json.loads(MODELS_JSON.read_text())
    embedders = [
        EmbedderSpec(
            id=m["id"],
            source=m["source"],
            license=m["license"],
            pooling=m["pooling"],
            query_prefix=m["queryPrefix"],
            max_tokens=m["maxTokens"],
            external_data=m.get("externalData"),
        )
        for m in raw["embedders"]
    ]
    rerankers = [
        RerankerSpec(
            id=m["id"],
            source=m["source"],
            license=m["license"],
            max_tokens=m["maxTokens"],
            external_data=m.get("externalData"),
        )
        for m in raw["rerankers"]
    ]
    s = raw["search"]
    search = SearchSettings(
        candidates=s["candidates"],
        results=s["results"],
        rrf_k=s["rrfK"],
        k1=s["bm25"]["k1"],
        b=s["bm25"]["b"],
    )
    return embedders, rerankers, search


def load_registry() -> list[dict]:
    return json.loads(REGISTRY.read_text())


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def load_page_text(doc_id: str) -> list[str]:
    """Per-page text written by `npm run extract:datasheets` (page 1 first)."""
    path = TEXT_CACHE / f"{doc_id}.json"
    if not path.exists():
        raise SystemExit(f"{path} is missing: run `npm run extract:datasheets` first")
    return json.loads(path.read_text())["pages"]
