"""Tests for the pipeline's guard rails.

The stages that call a model are not exercised here. What is tested is the
behaviour that must hold regardless of what any model says: the clock runs
first, and no compound verdict is produced from a structure no human
confirmed.
"""

from __future__ import annotations

from datetime import date

import pytest
from qdrant_client import AsyncQdrantClient

from app.chem.structures import normalise
from app.legal.clock import DisclosureKind, Urgency
from app.pipeline import (
    AnalysisState,
    ConfirmedStructure,
    Stage,
    confirm_structure,
    needs_human_confirmation,
    run_clock,
    run_report,
    run_search,
)
from app.rag.store import PriorArtStore

IBUPROFEN = "CC(C)Cc1ccc(cc1)C(C)C(=O)O"
TODAY = date(2026, 6, 1)


@pytest.fixture
async def store():
    client = AsyncQdrantClient(location=":memory:")
    store = PriorArtStore(client=client)
    yield store
    await store.close()


@pytest.fixture
def state() -> AnalysisState:
    return AnalysisState(submission_id="submission:test")


class TestClockRunsFirst:
    async def test_clock_sets_window_and_advances(self, state) -> None:
        await run_clock(
            state, disclosure=DisclosureKind.NOT_YET_DISCLOSED, today=TODAY
        )
        assert state.filing_window is not None
        assert state.filing_window.urgency is Urgency.SAFE
        assert state.stage is Stage.PARSE

    async def test_lost_window_redirects_to_process_patents(self, state) -> None:
        await run_clock(
            state,
            disclosure=DisclosureKind.JOURNAL_ARTICLE,
            disclosure_date=date(2025, 1, 1),
            today=TODAY,
        )
        assert state.filing_window.urgency is Urgency.LIKELY_LOST
        # The pipeline must tell the reader where value remains.
        assert any("process/route" in note for note in state.notes)

    async def test_report_refuses_without_a_window(self, state) -> None:
        with pytest.raises(RuntimeError, match="filing window"):
            await run_report(state)


class TestConfirmationGate:
    async def test_search_refuses_unconfirmed_structures(self, state, store) -> None:
        state.structures.append(
            ConfirmedStructure(
                label="7b",
                structure=normalise(IBUPROFEN),
                source="model_extraction",
            )
        )
        # A machine-read structure must never produce a novelty verdict on
        # its own: a wrong structure gives a confidently wrong answer.
        with pytest.raises(RuntimeError, match="no confirmed structures"):
            await run_search(state, store)

    async def test_search_refuses_with_no_structures_at_all(
        self, state, store
    ) -> None:
        with pytest.raises(RuntimeError, match="no confirmed structures"):
            await run_search(state, store)

    def test_confirming_marks_the_structure(self, state) -> None:
        state.structures.append(
            ConfirmedStructure(label="7b", structure=normalise(IBUPROFEN))
        )
        confirm_structure(
            state, label="7b", smiles=IBUPROFEN, confirmed_by="dr-rao"
        )
        assert state.confirmed
        assert state.confirmed[0].confirmed_by == "dr-rao"
        assert state.confirmed[0].source == "drawn"
        assert not state.unconfirmed

    def test_confirming_corrects_a_wrong_structure(self, state) -> None:
        state.structures.append(
            ConfirmedStructure(
                label="7b", structure=normalise("CC(=O)Oc1ccccc1C(=O)O")
            )
        )
        # The researcher redraws it: the corrected structure must replace the
        # extracted one, not sit alongside it.
        confirm_structure(
            state, label="7b", smiles=IBUPROFEN, confirmed_by="dr-rao"
        )
        assert len(state.structures) == 1
        assert state.structures[0].structure.inchikey == normalise(IBUPROFEN).inchikey

    def test_confirming_a_new_label_adds_it(self, state) -> None:
        confirm_structure(
            state, label="12", smiles=IBUPROFEN, confirmed_by="dr-rao"
        )
        assert len(state.confirmed) == 1

    def test_unparseable_confirmation_is_rejected(self, state) -> None:
        with pytest.raises(ValueError, match="could not parse"):
            confirm_structure(
                state, label="7b", smiles="@@@", confirmed_by="dr-rao"
            )

    def test_gate_reports_when_waiting(self, state) -> None:
        state.stage = Stage.AWAIT_CONFIRMATION
        state.structures.append(
            ConfirmedStructure(label="7b", structure=normalise(IBUPROFEN))
        )
        assert needs_human_confirmation(state)

        confirm_structure(
            state, label="7b", smiles=IBUPROFEN, confirmed_by="dr-rao"
        )
        assert not needs_human_confirmation(state)
