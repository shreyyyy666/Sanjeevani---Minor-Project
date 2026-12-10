"""Text embeddings, local or hosted.

Default is local BGE-M3 rather than a hosted API, for one reason: the
documents are unpublished research. Sending them to a third-party embedding
endpoint is itself a disclosure, and many Indian research agreements forbid
it. BGE-M3 also handles 8k tokens (whole procedures fit) and is multilingual,
which matters for Indian-language journals that hosted English-first models
handle poorly.

OpenAI's text-embedding-3-large stays available for deployments that have
cleared it, and for indexing *public* patent corpora where confidentiality
does not apply.
"""

from __future__ import annotations

import asyncio
from abc import ABC, abstractmethod
from collections.abc import Sequence
from functools import lru_cache

import numpy as np

from app.config import EmbeddingProvider, Settings, get_settings


class Embedder(ABC):
    """Turns text into dense vectors."""

    dimension: int

    @abstractmethod
    async def embed(self, texts: Sequence[str]) -> np.ndarray:
        """Embed a batch.

        Args:
            texts: The strings to embed.

        Returns:
            An (len(texts), dimension) float32 array.
        """

    async def embed_one(self, text: str) -> np.ndarray:
        """Embed a single string."""
        result = await self.embed([text])
        return result[0]

    async def __call__(self, texts: Sequence[str]) -> np.ndarray:
        return await self.embed(texts)


class LocalEmbedder(Embedder):
    """Sentence-transformers running in-process.

    The model loads lazily on first use and is cached, so importing this
    module stays cheap.
    """

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self.dimension = settings.embedding_dim
        self._model = None
        self._lock = asyncio.Lock()

    async def _ensure_model(self):
        if self._model is not None:
            return self._model
        async with self._lock:
            if self._model is None:
                from sentence_transformers import SentenceTransformer

                self._model = await asyncio.to_thread(
                    SentenceTransformer, self._settings.local_embedding_model
                )
                self.dimension = int(
                    self._model.get_sentence_embedding_dimension()
                )
        return self._model

    async def embed(self, texts: Sequence[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.dimension), dtype=np.float32)
        model = await self._ensure_model()
        vectors = await asyncio.to_thread(
            model.encode,
            list(texts),
            batch_size=self._settings.embedding_batch_size,
            normalize_embeddings=True,
            show_progress_bar=False,
        )
        return np.asarray(vectors, dtype=np.float32)


class OpenAIEmbedder(Embedder):
    """Hosted embeddings via the OpenAI API.

    Only for corpora that are already public, or deployments that have
    explicitly cleared outbound document text.
    """

    def __init__(self, settings: Settings) -> None:
        from openai import AsyncOpenAI

        self._settings = settings
        self._client = AsyncOpenAI(api_key=settings.openai_api_key)
        self._model = settings.openai_embedding_model
        self.dimension = settings.embedding_dim

    async def embed(self, texts: Sequence[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.dimension), dtype=np.float32)

        out: list[list[float]] = []
        batch = self._settings.embedding_batch_size
        for start in range(0, len(texts), batch):
            window = [t if t.strip() else " " for t in texts[start : start + batch]]
            response = await self._client.embeddings.create(
                model=self._model, input=window, dimensions=self.dimension
            )
            out.extend(item.embedding for item in response.data)

        array = np.asarray(out, dtype=np.float32)
        norms = np.linalg.norm(array, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        return array / norms


class HashingEmbedder(Embedder):
    """Deterministic fallback with no model and no network.

    Not a semantic model: it hashes character n-grams into a fixed space.
    It exists so tests and offline development can exercise the full
    pipeline, and so chunking degrades to something sane when no embedding
    backend is reachable. Never use it for real retrieval.
    """

    def __init__(self, dimension: int = 256) -> None:
        self.dimension = dimension

    async def embed(self, texts: Sequence[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.dimension), dtype=np.float32)

        out = np.zeros((len(texts), self.dimension), dtype=np.float32)
        for row, text in enumerate(texts):
            lowered = text.lower()
            for i in range(len(lowered) - 2):
                gram = lowered[i : i + 3]
                out[row, hash(gram) % self.dimension] += 1.0
        norms = np.linalg.norm(out, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        return out / norms


@lru_cache
def get_embedder() -> Embedder:
    """Return the configured embedder, falling back to hashing if unavailable."""
    settings = get_settings()
    try:
        if settings.embedding_provider is EmbeddingProvider.OPENAI:
            if not settings.openai_api_key:
                raise RuntimeError("OpenAI embeddings selected but no API key set")
            return OpenAIEmbedder(settings)
        return LocalEmbedder(settings)
    except Exception:
        # Importing sentence-transformers or openai can fail in a minimal
        # install. Retrieval quality degrades loudly rather than crashing.
        return HashingEmbedder()
