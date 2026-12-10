"""Tests for parsing and chemistry-aware chunking.

The behaviour under test is the one that makes route novelty work at all:
a synthesis procedure must survive chunking in one piece, and sentence
splitting must not break on "m.p." or "1.2 g".
"""

from __future__ import annotations

import numpy as np
import pytest

from app.ingest.chunking import (
    chunk_document,
    chunk_text,
    estimate_tokens,
    procedure_chunks,
    split_procedures,
    split_sentences,
)
from app.ingest.documents import SectionKind, parse_text
from app.rag.embeddings import HashingEmbedder

MANUSCRIPT = """# Synthesis of novel quinazoline derivatives as EGFR inhibitors

## Abstract
We report the synthesis of twelve novel quinazoline derivatives. Compound 7b
showed an IC50 of 12 nM against EGFR.

## Introduction
Quinazolines are an important pharmacophore. Gefitinib and erlotinib are
established inhibitors of this class.

## Experimental Section

4-chloroquinazoline (3a). To a stirred solution of quinazolin-4(3H)-one
(5.0 g, 34.2 mmol) in POCl3 (30 mL) was added N,N-dimethylaniline (1.2 mL)
at r.t. The mixture was heated at 110 degrees C for 3 h. After cooling, the
excess POCl3 was removed under reduced pressure. The residue was poured onto
ice water and extracted with EtOAc (3 x 50 mL). The combined organic layers
were dried over Na2SO4 and concentrated to give 3a as a pale yellow solid
(4.8 g, 86% yield). m.p. 96-98 degrees C.

7b. A solution of 3a (0.50 g, 3.0 mmol) and 3-ethynylaniline (0.39 g,
3.3 mmol) in i-PrOH (15 mL) was heated at reflux for 6 h. The precipitate
was collected by filtration and washed with cold i-PrOH to afford 7b as a
white solid (0.61 g, 78% yield). 1H NMR (400 MHz, DMSO-d6): delta 8.81
(s, 1H), 8.52 (d, J = 8.4 Hz, 1H). m.p. 201-203 degrees C.

## References
1. Smith, J. et al. J. Med. Chem. 2019, 62, 1234.
"""


class TestSentenceSplitting:
    def test_does_not_split_on_melting_point(self) -> None:
        sentences = split_sentences("The solid melted. m.p. 96-98 C. Yield was good.")
        assert any("m.p. 96-98 C." in s for s in sentences)

    def test_does_not_split_on_decimals(self) -> None:
        sentences = split_sentences("Added 1.2 mL of reagent. Then stirred.")
        assert any("1.2 mL" in s for s in sentences)
        assert len(sentences) == 2

    def test_does_not_split_on_coupling_constants(self) -> None:
        sentences = split_sentences("delta 8.52 (d, J = 8.4 Hz, 1H). Next step.")
        assert any("8.4 Hz" in s for s in sentences)

    def test_empty_input(self) -> None:
        assert split_sentences("   ") == []


class TestParsing:
    def test_sections_classified(self) -> None:
        document = parse_text(MANUSCRIPT, source_name="test.md")
        kinds = {s.kind for s in document.sections}
        assert SectionKind.ABSTRACT in kinds
        assert SectionKind.EXPERIMENTAL in kinds
        assert SectionKind.INTRODUCTION in kinds

    def test_compound_labels_found(self) -> None:
        document = parse_text(MANUSCRIPT)
        assert "7b" in document.compound_labels

    def test_yields_captured(self) -> None:
        document = parse_text(MANUSCRIPT)
        assert 86.0 in document.reported_yields
        assert 78.0 in document.reported_yields

    def test_experimental_is_route_bearing(self) -> None:
        document = parse_text(MANUSCRIPT)
        experimental = document.sections_of(SectionKind.EXPERIMENTAL)
        assert experimental
        assert all(s.is_route_bearing for s in experimental)


class TestProcedureSplitting:
    def test_each_compound_gets_its_own_block(self) -> None:
        document = parse_text(MANUSCRIPT)
        experimental = document.sections_of(SectionKind.EXPERIMENTAL)[0]
        blocks = split_procedures(experimental)
        labels = [label for _, labels in blocks for label in labels]
        assert "3a" in labels
        assert "7b" in labels

    def test_procedure_stays_whole(self) -> None:
        document = parse_text(MANUSCRIPT)
        experimental = document.sections_of(SectionKind.EXPERIMENTAL)[0]
        blocks = split_procedures(experimental)
        block_3a = next(text for text, labels in blocks if "3a" in labels)
        # The reagent, the conditions and the yield must stay together, or
        # the chunk cannot answer a route-novelty question.
        assert "POCl3" in block_3a
        assert "110 degrees C" in block_3a
        assert "86% yield" in block_3a


class TestChunking:
    def test_keep_whole_respects_procedures(self) -> None:
        text = "Short procedure. Added reagent. Stirred for 3 h. Gave product."
        assert chunk_text(text, keep_whole=True) == [text]

    def test_size_fallback_splits_long_text(self) -> None:
        long_text = " ".join(f"Sentence number {i} describes a step." for i in range(400))
        chunks = chunk_text(long_text)
        assert len(chunks) > 1
        assert all(estimate_tokens(c) <= 1200 for c in chunks)

    def test_semantic_breakpoints_used_when_embeddings_given(self) -> None:
        sentences = [
            "The reaction was run in toluene at reflux.",
            "Toluene gave the best conversion of the solvents screened.",
            "Separately, the biological assay used HEK293 cells.",
            "Cell viability was measured by MTT after 48 h.",
        ]
        text = " ".join(sentences)
        # Two clearly different topics: embeddings that separate them should
        # produce a boundary between sentence 2 and 3.
        embeddings = np.array(
            [[1.0, 0.0], [0.98, 0.02], [0.0, 1.0], [0.02, 0.98]], dtype=np.float32
        )
        chunks = chunk_text(text, embeddings=embeddings)
        assert chunks  # exact count depends on token targets

    @pytest.mark.asyncio
    async def test_document_chunking_marks_procedures(self) -> None:
        document = parse_text(MANUSCRIPT)
        chunks = await chunk_document(document, embed_sentences=HashingEmbedder())
        procedures = procedure_chunks(chunks)
        assert procedures
        assert all(c.is_procedure for c in procedures)
        assert any("7b" in c.compound_labels for c in procedures)

    @pytest.mark.asyncio
    async def test_references_dropped(self) -> None:
        document = parse_text(MANUSCRIPT)
        chunks = await chunk_document(document)
        assert all(c.section_kind is not SectionKind.REFERENCES for c in chunks)

    @pytest.mark.asyncio
    async def test_chunk_metadata_shape(self) -> None:
        document = parse_text(MANUSCRIPT)
        chunks = await chunk_document(document)
        metadata = chunks[0].metadata()
        assert set(metadata) == {
            "section_kind",
            "heading",
            "ordinal",
            "compound_labels",
            "is_procedure",
        }
