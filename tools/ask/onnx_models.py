"""Runs the embedding and reranking models with ONNX Runtime.

Mirrors app/lib/ask/encoder.ts: same tokenizer file, same truncation rules, same pooling, so the
browser embeds questions exactly as this script embedded the passages (checked by `parity`).
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from .config import EmbedderSpec, RerankerSpec

BATCH = 16


def _load_tokenizer(model_dir: Path) -> Tokenizer:
    tok = Tokenizer.from_file(str(model_dir / "tokenizer.json"))
    # Padding and truncation are done by hand below, identically in TypeScript.
    tok.no_padding()
    tok.no_truncation()
    return tok


def _pad_id(tok: Tokenizer) -> int:
    for token in ("[PAD]", "<pad>"):
        pid = tok.token_to_id(token)
        if pid is not None:
            return pid
    return 0


def truncate_single(ids: list[int], type_ids: list[int], max_tokens: int) -> tuple[list[int], list[int]]:
    """Keep the first max_tokens - 1 tokens and the final special token (e.g. [SEP])."""
    if len(ids) <= max_tokens:
        return ids, type_ids
    return ids[: max_tokens - 1] + ids[-1:], type_ids[: max_tokens - 1] + type_ids[-1:]


class _Session:
    def __init__(self, model_dir: Path):
        opts = ort.SessionOptions()
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        self.session = ort.InferenceSession(str(model_dir / "model.onnx"), opts, providers=["CPUExecutionProvider"])
        self.input_names = {i.name for i in self.session.get_inputs()}
        self.tokenizer = _load_tokenizer(model_dir)
        self.pad = _pad_id(self.tokenizer)

    def run(self, batch: list[tuple[list[int], list[int]]], output: str | None = None) -> np.ndarray:
        """Returns the named output, or the model's first output."""
        width = max(len(ids) for ids, _ in batch)
        ids = np.full((len(batch), width), self.pad, dtype=np.int64)
        types = np.zeros((len(batch), width), dtype=np.int64)
        mask = np.zeros((len(batch), width), dtype=np.int64)
        for r, (i, t) in enumerate(batch):
            ids[r, : len(i)] = i
            types[r, : len(t)] = t
            mask[r, : len(i)] = 1
        feeds = {"input_ids": ids, "attention_mask": mask, "token_type_ids": types}
        outputs = self.session.run(
            [output] if output else None, {k: v for k, v in feeds.items() if k in self.input_names}
        )
        self.mask = mask
        return outputs[0]


class Embedder:
    def __init__(self, spec: EmbedderSpec):
        self.spec = spec
        self.s = _Session(spec.dir)

    def encode_ids(self, text: str) -> tuple[list[int], list[int]]:
        enc = self.s.tokenizer.encode(text)
        return truncate_single(list(enc.ids), list(enc.type_ids), self.spec.max_tokens)

    def embed(self, texts: list[str], progress=None) -> np.ndarray:
        """Unit-length float32 vectors, one row per text."""
        rows: list[np.ndarray] = []
        for start in range(0, len(texts), BATCH):
            batch = [self.encode_ids(t) for t in texts[start : start + BATCH]]
            if self.spec.pooling == "model":
                pooled = self.s.run(batch, "sentence_embedding")  # (batch, dim)
            elif self.spec.pooling == "cls":
                pooled = self.s.run(batch)[:, 0, :]  # first token of (batch, tokens, dim)
            else:
                hidden = self.s.run(batch)  # (batch, tokens, dim)
                m = self.s.mask[:, :, None].astype(np.float32)
                pooled = (hidden * m).sum(axis=1) / np.clip(m.sum(axis=1), 1e-9, None)
            pooled = pooled / np.clip(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-12, None)
            rows.append(pooled.astype(np.float32))
            if progress:
                progress(min(start + BATCH, len(texts)), len(texts))
        return np.vstack(rows) if rows else np.zeros((0, 0), dtype=np.float32)

    def embed_query(self, question: str) -> np.ndarray:
        return self.embed([self.spec.query_prefix + question])[0]


class Reranker:
    def __init__(self, spec: RerankerSpec):
        self.spec = spec
        self.s = _Session(spec.dir)

    def encode_pair(self, query: str, passage: str) -> tuple[list[int], list[int]]:
        """Question + passage; if too long, drop the passage's last tenth of words until it fits."""
        words = passage.split()
        while True:
            enc = self.s.tokenizer.encode(query, " ".join(words))
            if len(enc.ids) <= self.spec.max_tokens or len(words) <= 1:
                return list(enc.ids), list(enc.type_ids)
            words = words[: len(words) - max(1, len(words) // 10)]

    def score(self, query: str, passages: list[str]) -> list[float]:
        out: list[float] = []
        for start in range(0, len(passages), BATCH):
            batch = [self.encode_pair(query, p) for p in passages[start : start + BATCH]]
            logits = self.s.run(batch)
            out.extend(float(x) for x in np.asarray(logits).reshape(len(batch), -1)[:, 0])
        return out


def quantize(vectors: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """int8 vectors with one float32 scale each: vector ≈ scale × int8 values."""
    scales = np.abs(vectors).max(axis=1) / 127.0
    scales[scales == 0] = 1.0
    q = np.clip(np.rint(vectors / scales[:, None]), -127, 127).astype(np.int8)
    return q, scales.astype(np.float32)
