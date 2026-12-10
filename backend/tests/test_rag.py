"""Tests for indexing and hybrid retrieval.

Runs against an in-memory Qdrant, so the fusion, filtering and reranking
paths are exercised for real rather than mocked. The embedder is the
deterministic hashing one: these tests check plumbing and filtering, not
semantic quality, which only a labelled benchmark can measure.
"""

from __future__ import annotations

from datetime import date

import pytest
from qdrant_client import AsyncQdrantClient

from app.chem.similarity import fingerprint_vector
from app.chem.structures import normalise
from app.rag.embeddings import HashingEmbedder
from app.rag.retrieval import RetrievalRequest, expand_queries, search_prior_art
from app.rag.store import PriorArtRecord, PriorArtStore, RecordKind

IMATINIB = "Cc1ccc(cc1Nc1nccc(n1)-c1cccnc1)NC(=O)c1ccc(cc1)CN1CCN(C)CC1"
IBUPROFEN = "CC(C)Cc1ccc(cc1)C(C)C(=O)O"
ASPIRIN = "CC(=O)Oc1ccccc1C(=O)O"


@pytest.fixture
async def store():
    """A prior-art store backed by in-memory Qdrant."""
    client = AsyncQdrantClient(location=":memory:")
    store = PriorArtStore(client=client)
    yield store
    await store.close()


@pytest.fixture
def embedder() -> HashingEmbedder:
    return HashingEmbedder(dimension=256)


async def _seed(store: PriorArtStore, embedder: HashingEmbedder) -> None:
    imatinib = normalise(IMATINIB)
    ibuprofen = normalise(IBUPROFEN)

    records = [
        PriorArtRecord(
            text=(
                "A compound of formula I wherein R1 is selected from "
                "pyridinyl and pyrimidinyl, useful as a protein kinase "
                "inhibitor for the treatment of chronic myeloid leukaemia."
            ),
            kind=RecordKind.PATENT_CLAIM,
            source_id="US5521184",
            published_on=date(1996, 5, 28),
            title="Pyrimidine derivatives",
            inchikey=imatinib.inchikey,
            skeleton_key=imatinib.skeleton_key,
            murcko_scaffold=imatinib.murcko_scaffold,
            smiles=imatinib.smiles,
            jurisdiction="US",
            is_claim=True,
        ),
        PriorArtRecord(
            text=(
                "Process for preparing 2-(4-isobutylphenyl)propionic acid by "
                "carbonylation of the corresponding alcohol in the presence "
                "of a palladium catalyst."
            ),
            kind=RecordKind.PATENT_DESCRIPTION,
            source_id="US4981995",
            published_on=date(1991, 1, 1),
            title="Process for ibuprofen",
            inchikey=ibuprofen.inchikey,
            skeleton_key=ibuprofen.skeleton_key,
            murcko_scaffold=ibuprofen.murcko_scaffold,
            smiles=ibuprofen.smiles,
            jurisdiction="US",
        ),
        PriorArtRecord(
            text=(
                "Quinazoline derivatives were prepared and evaluated against "
                "EGFR. The most potent analogue showed nanomolar activity."
            ),
            kind=RecordKind.PAPER,
            source_id="10.1021/jm-example",
            published_on=date(2019, 3, 1),
            title="Quinazoline EGFR inhibitors",
        ),
        PriorArtRecord(
            text="A later paper that must not count as prior art.",
            kind=RecordKind.PAPER,
            source_id="10.1021/too-late",
            published_on=date(2030, 1, 1),
            title="Future work",
        ),
    ]

    vectors = await embedder.embed([r.text for r in records])
    structures = {
        0: fingerprint_vector(imatinib.smiles),
        1: fingerprint_vector(ibuprofen.smiles),
    }
    await store.ensure_collection(text_dim=embedder.dimension)
    await store.index(records, vectors, structures)


class TestIndexing:
    async def test_index_and_exact_lookup(self, store, embedder) -> None:
        await _seed(store, embedder)
        hits = await store.find_exact(normalise(IMATINIB).inchikey)
        assert hits
        assert hits[0].record.source_id == "US5521184"
        assert hits[0].record.is_claim

    async def test_exact_lookup_misses_unknown_compound(self, store, embedder) -> None:
        await _seed(store, embedder)
        assert await store.find_exact(normalise(ASPIRIN).inchikey) == []

    async def test_vector_count_mismatch_is_rejected(self, store, embedder) -> None:
        await store.ensure_collection(text_dim=embedder.dimension)
        record = PriorArtRecord(
            text="x", kind=RecordKind.PAPER, source_id="s"
        )
        vectors = await embedder.embed(["a", "b"])
        with pytest.raises(ValueError, match="1 records but 2"):
            await store.index([record], vectors)

    async def test_delete_source_removes_submission(self, store, embedder) -> None:
        await _seed(store, embedder)
        await store.delete_source("10.1021/jm-example")
        result = await search_prior_art(
            RetrievalRequest(question="quinazoline EGFR inhibitors"),
            store,
            embedder,
        )
        assert all(
            h.record.source_id != "10.1021/jm-example" for h in result.hits
        )


class TestRetrieval:
    async def test_hybrid_search_returns_hits(self, store, embedder) -> None:
        await _seed(store, embedder)
        result = await search_prior_art(
            RetrievalRequest(question="protein kinase inhibitor for leukaemia"),
            store,
            embedder,
        )
        assert result.hits
        assert "US5521184" in result.citations()

    async def test_exact_match_surfaces_separately(self, store, embedder) -> None:
        await _seed(store, embedder)
        result = await search_prior_art(
            RetrievalRequest(
                question="is this compound claimed?",
                structure=normalise(IMATINIB),
            ),
            store,
            embedder,
        )
        # An exact identity hit is decisive, so it must not be buried in the
        # ranked list.
        assert result.has_exact_match
        assert result.exact_matches[0].record.source_id == "US5521184"

    async def test_date_filter_excludes_later_publications(
        self, store, embedder
    ) -> None:
        await _seed(store, embedder)
        result = await search_prior_art(
            RetrievalRequest(
                question="a later paper that must not count",
                published_before=date(2026, 1, 1),
            ),
            store,
            embedder,
        )
        # Published after the priority date, so it is not prior art.
        assert all(h.record.source_id != "10.1021/too-late" for h in result.hits)

    async def test_claims_only_filter(self, store, embedder) -> None:
        await _seed(store, embedder)
        result = await search_prior_art(
            RetrievalRequest(
                question="compound of formula I kinase inhibitor",
                claims_only=True,
            ),
            store,
            embedder,
        )
        assert result.hits
        assert all(h.record.is_claim for h in result.hits)

    async def test_submission_is_excluded(self, store, embedder) -> None:
        await _seed(store, embedder)
        result = await search_prior_art(
            RetrievalRequest(
                question="quinazoline",
                exclude_source_ids=["10.1021/jm-example"],
            ),
            store,
            embedder,
        )
        assert all(
            h.record.source_id != "10.1021/jm-example" for h in result.hits
        )

    async def test_claim_text_outranks_description(self, store, embedder) -> None:
        await _seed(store, embedder)
        result = await search_prior_art(
            RetrievalRequest(
                question="kinase inhibitor compound",
                structure=normalise(IMATINIB),
            ),
            store,
            embedder,
        )
        # Claim text defines legal scope, so the reranker boosts it.
        assert result.hits
        assert result.hits[0].record.is_claim


class TestQueryExpansion:
    def test_structure_adds_identifier_queries(self) -> None:
        queries = expand_queries("is this new?", normalise(IMATINIB))
        assert len(queries) > 1
        assert any("InChIKey" not in q and "C" in q for q in queries)
        assert any("core" in q for q in queries)

    def test_no_structure_leaves_one_query(self) -> None:
        assert expand_queries("is this new?", None) == ["is this new?"]

    def test_duplicates_removed(self) -> None:
        queries = expand_queries("test", None)
        assert len(queries) == len(set(queries))
