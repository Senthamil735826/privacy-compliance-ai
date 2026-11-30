from functools import lru_cache
import hashlib
import os
import re
from typing import Any

import numpy as np


MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
EMBEDDING_DIMENSION = 384


class _LightweightHashEncoder:
    """Lightweight 384-d unit-normalized feature-hashing encoder for serverless environments."""

    def __init__(self, dimension: int = EMBEDDING_DIMENSION) -> None:
        self.dimension = dimension

    def encode(
        self,
        texts: list[str],
        convert_to_numpy: bool = True,
        normalize_embeddings: bool = True,
        show_progress_bar: bool = False,
    ) -> np.ndarray:
        del convert_to_numpy, show_progress_bar
        vectors = np.zeros((len(texts), self.dimension), dtype=np.float32)

        for row_idx, raw_text in enumerate(texts):
            tokens = re.findall(r"[a-z0-9]+", raw_text.lower())
            if not tokens:
                tokens = [raw_text.lower()]

            for token in tokens:
                digest = hashlib.sha256(token.encode("utf-8")).digest()
                bucket = int.from_bytes(digest[:4], "little") % self.dimension
                sign = 1.0 if (digest[4] % 2 == 0) else -1.0
                vectors[row_idx, bucket] += sign

            norm = float(np.linalg.norm(vectors[row_idx]))
            if norm == 0.0:
                vectors[row_idx, 0] = 1.0
            elif normalize_embeddings:
                vectors[row_idx] /= norm

        return vectors


@lru_cache(maxsize=1)
def get_embedding_model() -> Any:
    """Load SentenceTransformer when installed, or fall back to the lightweight NumPy encoder."""
    if os.getenv("VERCEL"):
        os.environ.setdefault("HF_HOME", "/tmp/huggingface")
        return _LightweightHashEncoder()
    try:
        from sentence_transformers import SentenceTransformer

        return SentenceTransformer(MODEL_NAME)
    except ImportError:
        return _LightweightHashEncoder()


def embed_texts(texts: list[str]) -> np.ndarray:
    """Convert a list of text chunks into normalized embedding vectors."""
    if not texts:
        return np.empty((0, EMBEDDING_DIMENSION), dtype=np.float32)

    if any(not isinstance(text, str) or not text.strip() for text in texts):
        raise ValueError("Every input must be a non-empty string.")

    vectors = get_embedding_model().encode(
        texts,
        convert_to_numpy=True,
        normalize_embeddings=True,
        show_progress_bar=False,
    )

    vectors = np.asarray(vectors, dtype=np.float32)

    if vectors.shape != (len(texts), EMBEDDING_DIMENSION):
        raise ValueError(
            f"Unexpected embedding shape: {vectors.shape}"
        )

    if not np.isfinite(vectors).all():
        raise ValueError("Embedding vectors contain invalid numeric values.")

    return vectors


def embed_query(query: str) -> np.ndarray:
    """Convert a search query into one normalized embedding vector."""
    if not isinstance(query, str) or not query.strip():
        raise ValueError("Query must be a non-empty string.")

    return embed_texts([query])[0]
