"""Qdrant-backed prior-art store.

Three vectors live on every point, which is why Qdrant was chosen over a
single-vector store:

* `text`     -- dense semantic embedding of the chunk.
* `sparse`   -- BM25-style lexical weights. Chemical names, reagent names and
                patent numbers are exact tokens; a purely dense search loses
                them, so lexical and semantic scores are fused.
* `structure`-- Morgan fingerprint of the compound a chunk is about, when
                known. This makes "find prior art about structurally similar
                compounds" a vector query rather than a separate pipeline.

Payload carries the patent/paper identifiers, dates and section kind used for
filtering, so retrieval can be restricted to, for example, procedures
published before a priority date.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import date
from enum import StrEnum

import numpy as np
from qdrant_client import AsyncQdrantClient, models

from app.config import get_settings

TEXT_VECTOR = "text"
SPARSE_VECTOR = "sparse"
STRUCTURE_VECTOR = "structure"


class RecordKind(StrEnum):
    """Where a prior-art record came from."""

    PATENT_CLAIM = "patent_claim"
    PATENT_DESCRIPTION = "patent_description"
    PAPER = "paper"
    THESIS = "thesis"
    CONFERENCE_ABSTRACT = "conference_abstract"
    REACTION_RECORD = "reaction_record"
    # The researcher's own submission, indexed only for the duration of a run.
    SUBMISSION = "submission"


@dataclass(slots=True)
class PriorArtRecord:
    """One indexable piece of prior art.

    Attributes:
        text: The passage itself.
        kind: Source type.
        source_id: Stable identifier, e.g. "US9345678B2" or a DOI.
        published_on: Publication date. Prior art only counts if it predates
            the priority date, so this drives a hard filter.
        title: Human-readable title.
        inchikey: Compound identity, when the record is about one compound.
        skeleton_key: First InChIKey block, for stereo/tautomer matching.
        murcko_scaffold: Scaffold SMILES, for series matching.
        smiles: Canonical SMILES of the compound.
        jurisdiction: Patent office code, for patents.
        is_claim: True for claim text, which is what defines legal scope.
        extra: Anything else worth storing on the payload.
    """

    text: str
    kind: RecordKind
    source_id: str
    published_on: date | None = None
    title: str = ""
    inchikey: str | None = None
    skeleton_key: str | None = None
    murcko_scaffold: str | None = None
    smiles: str | None = None
    jurisdiction: str | None = None
    is_claim: bool = False
    extra: dict[str, object] = field(default_factory=dict)

    def payload(self) -> dict[str, object]:
        data: dict[str, object] = {
            "text": self.text,
            "kind": self.kind.value,
            "source_id": self.source_id,
            "title": self.title,
            "is_claim": self.is_claim,
        }
        if self.published_on:
            data["published_on"] = self.published_on.isoformat()
            data["published_ts"] = int(
                self.published_on.strftime("%Y%m%d")
            )  # integer range filters are cheap
        for key in (
            "inchikey",
            "skeleton_key",
            "murcko_scaffold",
            "smiles",
            "jurisdiction",
        ):
            value = getattr(self, key)
            if value:
                data[key] = value
        data.update(self.extra)
        return data

    def point_id(self) -> str:
        """Deterministic id, so re-indexing the same passage is idempotent."""
        seed = f"{self.source_id}|{self.kind.value}|{hash(self.text)}"
        return str(uuid.uuid5(uuid.NAMESPACE_URL, seed))


@dataclass(slots=True)
class ScoredRecord:
    """A retrieved record with its score."""

    record: PriorArtRecord
    score: float
    retrieval: str = "hybrid"  # which channel found it


def _sparse_weights(text: str) -> models.SparseVector:
    """Build a lexical sparse vector by token hashing.

    A served BM25 model is better, but this keeps the lexical channel working
    with no extra service: chemical names and patent numbers still match
    exactly, which is the point of having the channel at all.
    """
    import re
    from collections import Counter

    tokens = re.findall(r"[a-z0-9][a-z0-9\-']*", text.lower())
    if not tokens:
        return models.SparseVector(indices=[], values=[])

    counts = Counter(tokens)
    total = sum(counts.values())
    indices: list[int] = []
    values: list[float] = []
    for token, count in counts.items():
        indices.append(abs(hash(token)) % (2**31 - 1))
        # Sublinear term frequency: rare exact tokens stay influential.
        values.append(float(1.0 + np.log(count)) / float(np.sqrt(total)))
    return models.SparseVector(indices=indices, values=values)


class PriorArtStore:
    """Async wrapper over a Qdrant collection of prior art."""

    def __init__(self, client: AsyncQdrantClient | None = None) -> None:
        settings = get_settings()
        self._settings = settings
        self._collection = settings.qdrant_collection
        self._client = client or AsyncQdrantClient(
            url=settings.qdrant_url,
            api_key=settings.qdrant_api_key,
            timeout=int(settings.qdrant_timeout_s),
        )

    @property
    def client(self) -> AsyncQdrantClient:
        return self._client

    async def ensure_collection(self, *, text_dim: int) -> None:
        """Create the collection and payload indexes if absent.

        Args:
            text_dim: Dimension of the dense text embeddings in use.
        """
        if await self._client.collection_exists(self._collection):
            return

        await self._client.create_collection(
            collection_name=self._collection,
            vectors_config={
                TEXT_VECTOR: models.VectorParams(
                    size=text_dim, distance=models.Distance.COSINE
                ),
                STRUCTURE_VECTOR: models.VectorParams(
                    size=self._settings.morgan_bits,
                    distance=models.Distance.COSINE,
                    # Fingerprints are sparse and bulky; keep them on disk.
                    on_disk=True,
                ),
            },
            sparse_vectors_config={
                SPARSE_VECTOR: models.SparseVectorParams(
                    index=models.SparseIndexParams(on_disk=False)
                )
            },
        )

        for field_name, schema in (
            ("kind", models.PayloadSchemaType.KEYWORD),
            ("source_id", models.PayloadSchemaType.KEYWORD),
            ("inchikey", models.PayloadSchemaType.KEYWORD),
            ("skeleton_key", models.PayloadSchemaType.KEYWORD),
            ("murcko_scaffold", models.PayloadSchemaType.KEYWORD),
            ("jurisdiction", models.PayloadSchemaType.KEYWORD),
            ("is_claim", models.PayloadSchemaType.BOOL),
            ("published_ts", models.PayloadSchemaType.INTEGER),
        ):
            await self._client.create_payload_index(
                collection_name=self._collection,
                field_name=field_name,
                field_schema=schema,
            )

    async def index(
        self,
        records: Sequence[PriorArtRecord],
        text_vectors: np.ndarray,
        structure_vectors: dict[int, np.ndarray] | None = None,
    ) -> int:
        """Upsert records.

        Args:
            records: The records to index.
            text_vectors: Dense vectors aligned with `records`.
            structure_vectors: Optional map from record index to fingerprint.

        Returns:
            The number of points written.

        Raises:
            ValueError: If vector and record counts disagree.
        """
        if len(records) != len(text_vectors):
            raise ValueError(
                f"{len(records)} records but {len(text_vectors)} text vectors"
            )
        if not records:
            return 0

        structure_vectors = structure_vectors or {}
        points: list[models.PointStruct] = []
        for i, record in enumerate(records):
            vectors: dict[str, object] = {
                TEXT_VECTOR: text_vectors[i].tolist(),
                SPARSE_VECTOR: _sparse_weights(record.text),
            }
            fingerprint = structure_vectors.get(i)
            if fingerprint is not None:
                vectors[STRUCTURE_VECTOR] = fingerprint.tolist()
            points.append(
                models.PointStruct(
                    id=record.point_id(),
                    vector=vectors,
                    payload=record.payload(),
                )
            )

        await self._client.upsert(
            collection_name=self._collection, points=points, wait=True
        )
        return len(points)

    async def delete_source(self, source_id: str) -> None:
        """Remove every point from one source.

        Used to honour the ephemeral-documents setting: once a run finishes,
        the researcher's own submission is deleted from the index.
        """
        await self._client.delete(
            collection_name=self._collection,
            points_selector=models.FilterSelector(
                filter=models.Filter(
                    must=[
                        models.FieldCondition(
                            key="source_id",
                            match=models.MatchValue(value=source_id),
                        )
                    ]
                )
            ),
            wait=True,
        )

    @staticmethod
    def build_filter(
        *,
        published_before: date | None = None,
        kinds: Sequence[RecordKind] | None = None,
        claims_only: bool = False,
        exclude_source_ids: Sequence[str] | None = None,
        skeleton_key: str | None = None,
        murcko_scaffold: str | None = None,
    ) -> models.Filter | None:
        """Assemble a payload filter.

        Args:
            published_before: Keep only records published before this date.
                Prior art published after the priority date is irrelevant.
            kinds: Restrict to these record kinds.
            claims_only: Keep only patent claim text.
            exclude_source_ids: Drop these sources, e.g. the researcher's own
                submission, and their own earlier papers when self-collision
                is being handled separately.
            skeleton_key: Require this compound skeleton.
            murcko_scaffold: Require this scaffold.

        Returns:
            The filter, or None when no conditions were given.
        """
        must: list[models.Condition] = []
        must_not: list[models.Condition] = []

        if published_before is not None:
            must.append(
                models.FieldCondition(
                    key="published_ts",
                    range=models.Range(lt=int(published_before.strftime("%Y%m%d"))),
                )
            )
        if kinds:
            must.append(
                models.FieldCondition(
                    key="kind",
                    match=models.MatchAny(any=[k.value for k in kinds]),
                )
            )
        if claims_only:
            must.append(
                models.FieldCondition(
                    key="is_claim", match=models.MatchValue(value=True)
                )
            )
        if skeleton_key:
            must.append(
                models.FieldCondition(
                    key="skeleton_key", match=models.MatchValue(value=skeleton_key)
                )
            )
        if murcko_scaffold:
            must.append(
                models.FieldCondition(
                    key="murcko_scaffold",
                    match=models.MatchValue(value=murcko_scaffold),
                )
            )
        for source_id in exclude_source_ids or []:
            must_not.append(
                models.FieldCondition(
                    key="source_id", match=models.MatchValue(value=source_id)
                )
            )

        if not must and not must_not:
            return None
        return models.Filter(must=must or None, must_not=must_not or None)

    async def search_hybrid(
        self,
        *,
        query_text: str,
        query_vector: np.ndarray,
        structure_vector: np.ndarray | None = None,
        limit: int | None = None,
        query_filter: models.Filter | None = None,
    ) -> list[ScoredRecord]:
        """Run dense, lexical and structural channels and fuse the results.

        Qdrant's server-side prefetch runs all channels in one round trip and
        fuses them with reciprocal rank fusion, which needs no score
        calibration between channels.

        Args:
            query_text: Text used for the lexical channel.
            query_vector: Dense embedding of the query.
            structure_vector: Fingerprint of the query compound, if any.
            limit: Candidates to return. Defaults to the configured value.
            query_filter: Payload filter to apply to every channel.

        Returns:
            Fused, scored records, best first.
        """
        candidates = limit or self._settings.retrieval_candidates
        over_fetch = candidates * 2

        prefetch = [
            models.Prefetch(
                query=query_vector.tolist(),
                using=TEXT_VECTOR,
                limit=over_fetch,
                filter=query_filter,
            ),
            models.Prefetch(
                query=_sparse_weights(query_text),
                using=SPARSE_VECTOR,
                limit=over_fetch,
                filter=query_filter,
            ),
        ]
        if structure_vector is not None:
            prefetch.append(
                models.Prefetch(
                    query=structure_vector.tolist(),
                    using=STRUCTURE_VECTOR,
                    limit=over_fetch,
                    filter=query_filter,
                )
            )

        response = await self._client.query_points(
            collection_name=self._collection,
            prefetch=prefetch,
            query=models.FusionQuery(fusion=models.Fusion.RRF),
            limit=candidates,
            with_payload=True,
        )
        return [_to_scored(point) for point in response.points]

    async def find_exact(self, inchikey: str) -> list[ScoredRecord]:
        """Look up records for an exact compound identity.

        This is the cheapest and most decisive check: an exact InChIKey hit in
        a patent claim means the compound itself is already claimed.
        """
        points, _ = await self._client.scroll(
            collection_name=self._collection,
            scroll_filter=models.Filter(
                must=[
                    models.FieldCondition(
                        key="inchikey", match=models.MatchValue(value=inchikey)
                    )
                ]
            ),
            limit=50,
            with_payload=True,
        )
        return [_to_scored(p, score=1.0, retrieval="exact") for p in points]

    async def close(self) -> None:
        await self._client.close()


def _to_scored(point: object, *, score: float | None = None, retrieval: str = "hybrid"):
    payload = getattr(point, "payload", None) or {}
    published = payload.get("published_on")
    record = PriorArtRecord(
        text=str(payload.get("text", "")),
        kind=RecordKind(str(payload.get("kind", RecordKind.PAPER.value))),
        source_id=str(payload.get("source_id", "")),
        published_on=date.fromisoformat(published) if published else None,
        title=str(payload.get("title", "")),
        inchikey=payload.get("inchikey"),
        skeleton_key=payload.get("skeleton_key"),
        murcko_scaffold=payload.get("murcko_scaffold"),
        smiles=payload.get("smiles"),
        jurisdiction=payload.get("jurisdiction"),
        is_claim=bool(payload.get("is_claim", False)),
    )
    return ScoredRecord(
        record=record,
        score=float(score if score is not None else getattr(point, "score", 0.0)),
        retrieval=retrieval,
    )
