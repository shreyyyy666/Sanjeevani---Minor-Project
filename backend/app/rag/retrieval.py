"""Retrieval orchestration for novelty questions.

A single query embedding is not enough for prior-art search. The same
compound is described as a trade name in one patent, a systematic name in
another, and "the title compound" in a third. So each question is expanded
into several queries -- lexical identifiers, scaffold language, and a
hypothetical patent-claim phrasing -- and the result sets are fused.

Everything is filtered by date: a record published after the priority date
is not prior art, and showing it to a researcher as if it were is a
correctness bug, not a ranking one.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import date

from app.chem.similarity import fingerprint_vector
from app.chem.structures import NormalisedStructure
from app.rag.embeddings import Embedder, get_embedder
from app.rag.rerank import rerank
from app.rag.store import PriorArtStore, RecordKind, ScoredRecord


@dataclass(slots=True)
class RetrievalRequest:
    """One prior-art question.

    Attributes:
        question: Natural-language question, used for reranking.
        queries: Query strings to search with. Expanded automatically when
            left empty.
        structure: The compound in question, if any.
        published_before: Only consider records published before this date.
        kinds: Restrict to these record kinds.
        claims_only: Search only patent claim text.
        exclude_source_ids: Sources to ignore, e.g. the user's submission.
        top_k: Results to keep after reranking.
    """

    question: str
    queries: list[str] = field(default_factory=list)
    structure: NormalisedStructure | None = None
    published_before: date | None = None
    kinds: Sequence[RecordKind] | None = None
    claims_only: bool = False
    exclude_source_ids: Sequence[str] = ()
    top_k: int | None = None


@dataclass(slots=True)
class RetrievalResult:
    """What retrieval found.

    Attributes:
        hits: Reranked records, best first.
        exact_matches: Records sharing the query compound's exact InChIKey.
            Decisive on their own, so kept separate from ranked results.
        queries_used: The expanded queries that were searched.
    """

    hits: list[ScoredRecord] = field(default_factory=list)
    exact_matches: list[ScoredRecord] = field(default_factory=list)
    queries_used: list[str] = field(default_factory=list)

    @property
    def has_exact_match(self) -> bool:
        return bool(self.exact_matches)

    def citations(self, limit: int = 10) -> list[str]:
        """Source identifiers, for the report's prior-art list."""
        seen: list[str] = []
        for scored in self.exact_matches + self.hits:
            if scored.record.source_id and scored.record.source_id not in seen:
                seen.append(scored.record.source_id)
            if len(seen) >= limit:
                break
        return seen


def expand_queries(
    question: str, structure: NormalisedStructure | None
) -> list[str]:
    """Build several query strings from one question.

    No model is needed: the useful expansions here are structural
    identifiers, which are deterministic. An LLM-written hypothetical claim
    can be appended by the caller when one is wanted.

    Args:
        question: The question being asked.
        structure: The compound, if the question is about one.

    Returns:
        Query strings, most specific first.
    """
    queries = [question.strip()]
    if structure is not None:
        queries.append(structure.smiles)
        queries.append(f"{structure.formula} {structure.inchikey}")
        if structure.murcko_scaffold:
            queries.append(
                f"compound of formula comprising core {structure.murcko_scaffold}"
            )
    return [q for q in dict.fromkeys(q for q in queries if q.strip())]


async def search_prior_art(
    request: RetrievalRequest,
    store: PriorArtStore,
    embedder: Embedder | None = None,
) -> RetrievalResult:
    """Search prior art for one question.

    Args:
        request: The question and its filters.
        store: The prior-art store to search.
        embedder: Embedder to use. Defaults to the configured one.

    Returns:
        Exact matches plus reranked hits.
    """
    embedder = embedder or get_embedder()
    queries = request.queries or expand_queries(request.question, request.structure)

    exact: list[ScoredRecord] = []
    if request.structure is not None:
        exact = await store.find_exact(request.structure.inchikey)

    query_filter = store.build_filter(
        published_before=request.published_before,
        kinds=request.kinds,
        claims_only=request.claims_only,
        exclude_source_ids=request.exclude_source_ids,
    )

    structure_vector = (
        fingerprint_vector(request.structure.smiles)
        if request.structure is not None
        else None
    )

    vectors = await embedder.embed(queries)
    pooled: dict[str, ScoredRecord] = {}

    for query, vector in zip(queries, vectors, strict=True):
        found = await store.search_hybrid(
            query_text=query,
            query_vector=vector,
            structure_vector=structure_vector,
            query_filter=query_filter,
        )
        for scored in found:
            key = f"{scored.record.source_id}|{scored.record.text[:120]}"
            existing = pooled.get(key)
            # Keep the best score a record achieved on any query.
            if existing is None or scored.score > existing.score:
                pooled[key] = scored

    hits = await rerank(
        request.question,
        list(pooled.values()),
        query_structure=request.structure,
        top_k=request.top_k,
    )

    return RetrievalResult(
        hits=hits,
        exact_matches=exact,
        queries_used=queries,
    )
