"""Cross-encoder reranking.

Retrieval fetches ~60 candidates cheaply; the reranker reads each
(query, passage) pair properly and reorders them. This stage matters more
here than in ordinary RAG: patent claim language is adversarially general
("a compound of formula I wherein R1 is selected from..."), so passages that
look semantically distant on an embedding can be the ones that actually
cover the query compound.

A domain signal is then layered on top of the model score, because relevance
to a *novelty* question is not the same as topical similarity: claim text
outranks description text, and a record about the same scaffold outranks a
record that merely discusses the same disease.
"""

from __future__ import annotations

import asyncio
from collections.abc import Sequence
from functools import lru_cache

from app.chem.structures import NormalisedStructure
from app.config import get_settings
from app.rag.store import RecordKind, ScoredRecord

# Multipliers applied after reranking. Tuned by hand; the benchmark set is
# what should set these once it exists.
_CLAIM_BOOST = 1.35
_SAME_SKELETON_BOOST = 1.5
_SAME_SCAFFOLD_BOOST = 1.2
_KIND_WEIGHTS: dict[RecordKind, float] = {
    RecordKind.PATENT_CLAIM: 1.3,
    RecordKind.PATENT_DESCRIPTION: 1.1,
    RecordKind.REACTION_RECORD: 1.05,
    RecordKind.PAPER: 1.0,
    RecordKind.THESIS: 1.0,
    RecordKind.CONFERENCE_ABSTRACT: 0.95,
    RecordKind.SUBMISSION: 0.0,  # never rank the user's own text as prior art
}


class Reranker:
    """Cross-encoder scorer with a no-model fallback."""

    def __init__(self, model_name: str | None = None) -> None:
        self._model_name = model_name or get_settings().rerank_model
        self._model = None
        self._unavailable = False
        self._lock = asyncio.Lock()

    async def _ensure_model(self):
        if self._model is not None or self._unavailable:
            return self._model
        async with self._lock:
            if self._model is None and not self._unavailable:
                try:
                    from sentence_transformers import CrossEncoder

                    self._model = await asyncio.to_thread(
                        CrossEncoder, self._model_name
                    )
                except Exception:
                    # Keep running on fused retrieval scores alone.
                    self._unavailable = True
        return self._model

    async def score(self, query: str, passages: Sequence[str]) -> list[float]:
        """Score each passage against the query.

        Args:
            query: The question or query text.
            passages: Candidate passages.

        Returns:
            One score per passage. Returns zeros when no model is available,
            which leaves the retrieval order untouched.
        """
        if not passages:
            return []
        model = await self._ensure_model()
        if model is None:
            return [0.0] * len(passages)

        pairs = [(query, p) for p in passages]
        scores = await asyncio.to_thread(model.predict, pairs)
        return [float(s) for s in scores]


@lru_cache
def get_reranker() -> Reranker:
    return Reranker()


def _domain_multiplier(
    scored: ScoredRecord, query_structure: NormalisedStructure | None
) -> float:
    multiplier = _KIND_WEIGHTS.get(scored.record.kind, 1.0)
    if scored.record.is_claim:
        multiplier *= _CLAIM_BOOST
    if query_structure is not None:
        if (
            scored.record.skeleton_key
            and scored.record.skeleton_key == query_structure.skeleton_key
        ):
            multiplier *= _SAME_SKELETON_BOOST
        elif (
            scored.record.murcko_scaffold
            and query_structure.murcko_scaffold
            and scored.record.murcko_scaffold == query_structure.murcko_scaffold
        ):
            multiplier *= _SAME_SCAFFOLD_BOOST
    return multiplier


async def rerank(
    query: str,
    candidates: Sequence[ScoredRecord],
    *,
    query_structure: NormalisedStructure | None = None,
    top_k: int | None = None,
) -> list[ScoredRecord]:
    """Rerank candidates for a novelty question.

    Args:
        query: The query text.
        candidates: Records from hybrid retrieval.
        query_structure: The researcher's compound, used for domain boosts.
        top_k: How many to keep. Defaults to the configured value.

    Returns:
        The best candidates, best first, with `score` replaced by the
        combined rerank score.
    """
    if not candidates:
        return []

    keep = top_k or get_settings().retrieval_top_k
    model_scores = await get_reranker().score(
        query, [c.record.text for c in candidates]
    )

    # Fall back to the fused retrieval score when the cross-encoder is absent.
    use_model = any(s != 0.0 for s in model_scores)

    ranked: list[ScoredRecord] = []
    for candidate, model_score in zip(candidates, model_scores, strict=True):
        base = model_score if use_model else candidate.score
        combined = base * _domain_multiplier(candidate, query_structure)
        ranked.append(
            ScoredRecord(
                record=candidate.record,
                score=round(float(combined), 6),
                retrieval="reranked" if use_model else candidate.retrieval,
            )
        )

    ranked.sort(key=lambda r: r.score, reverse=True)
    return [r for r in ranked if r.record.kind is not RecordKind.SUBMISSION][:keep]
