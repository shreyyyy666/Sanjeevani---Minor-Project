"""The analysis pipeline.

Order matters, and it is not the obvious one. The disclosure clock is
computed *first*, before any search, because it decides whether the search
is worth running at all: if the work was published in a journal eight months
ago with no provisional filed, the compound question is already settled and
the useful answer is about process patents instead.

The human-confirmation step is a real gate, not a formality. Machine-read
structures are wrong often enough that running a novelty verdict on an
unconfirmed structure would make the product untrustworthy. `analyse` will
refuse to produce a compound verdict on structures nobody has confirmed.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from enum import StrEnum

from app.agents.agents import AnalysisDeps, extraction_agent, novelty_agent, report_agent
from app.agents.schemas import (
    Confidence,
    ExtractionResult,
    NoveltyVerdict,
    PatentabilityReport,
)
from app.chem.section3d import Section3dAssessment, assess as assess_3d
from app.chem.similarity import MatchKind, classify_match
from app.chem.structures import NormalisedStructure, try_normalise
from app.ingest.chunking import Chunk, chunk_document
from app.ingest.documents import ParsedDocument
from app.legal.clock import DisclosureKind, FilingWindow, Urgency, assess_window
from app.rag.embeddings import get_embedder
from app.rag.retrieval import RetrievalRequest, RetrievalResult, search_prior_art
from app.rag.store import PriorArtStore


class Stage(StrEnum):
    """Pipeline stages, in order."""

    CLOCK = "clock"
    PARSE = "parse"
    CHUNK = "chunk"
    EXTRACT = "extract"
    AWAIT_CONFIRMATION = "await_confirmation"
    SEARCH = "search"
    ASSESS = "assess"
    REPORT = "report"
    DONE = "done"


@dataclass(slots=True)
class ConfirmedStructure:
    """A structure a human has checked.

    Attributes:
        label: The paper's label for it.
        structure: The normalised structure.
        confirmed_by: Who confirmed it. Empty means unconfirmed, and the
            pipeline will not produce a compound verdict from it.
        source: How it arrived: 'author_smiles', 'drawn', 'name_conversion'
            or 'model_extraction'.
    """

    label: str
    structure: NormalisedStructure
    confirmed_by: str = ""
    source: str = "model_extraction"

    @property
    def is_confirmed(self) -> bool:
        return bool(self.confirmed_by)


@dataclass(slots=True)
class AnalysisState:
    """Everything one run accumulates.

    Kept as one object so a run can be paused at the confirmation gate,
    persisted, and resumed when the researcher returns.
    """

    submission_id: str
    stage: Stage = Stage.CLOCK
    filing_window: FilingWindow | None = None
    document: ParsedDocument | None = None
    chunks: list[Chunk] = field(default_factory=list)
    extraction: ExtractionResult | None = None
    structures: list[ConfirmedStructure] = field(default_factory=list)
    retrieval: dict[str, RetrievalResult] = field(default_factory=dict)
    verdicts: list[NoveltyVerdict] = field(default_factory=list)
    section_3d: dict[str, Section3dAssessment] = field(default_factory=dict)
    report: PatentabilityReport | None = None
    notes: list[str] = field(default_factory=list)

    @property
    def unconfirmed(self) -> list[ConfirmedStructure]:
        return [s for s in self.structures if not s.is_confirmed]

    @property
    def confirmed(self) -> list[ConfirmedStructure]:
        return [s for s in self.structures if s.is_confirmed]


async def run_clock(
    state: AnalysisState,
    *,
    disclosure: DisclosureKind,
    disclosure_date: date | None = None,
    provisional_filed_on: date | None = None,
    today: date | None = None,
) -> AnalysisState:
    """Compute the filing window before anything else.

    Args:
        state: The run state.
        disclosure: What disclosure has happened or is planned.
        disclosure_date: When.
        provisional_filed_on: When a provisional was filed, if any.
        today: Date override for tests.

    Returns:
        The state, with `filing_window` set.
    """
    state.filing_window = assess_window(
        disclosure=disclosure,
        disclosure_date=disclosure_date,
        provisional_filed_on=provisional_filed_on,
        today=today,
    )
    if state.filing_window.urgency is Urgency.LIKELY_LOST:
        state.notes.append(
            "Compound novelty is probably already lost. The analysis will "
            "focus on process/route patentability, which may still be open."
        )
    state.stage = Stage.PARSE
    return state


async def run_extraction(
    state: AnalysisState, document: ParsedDocument
) -> AnalysisState:
    """Chunk the document and extract compounds and reaction steps.

    Structures that arrive as explicit SMILES from the author are marked
    `author_smiles`; everything the model inferred stays unconfirmed.

    Args:
        state: The run state.
        document: The parsed manuscript.

    Returns:
        The state, paused at the confirmation gate.
    """
    state.document = document
    embedder = get_embedder()
    state.chunks = await chunk_document(document, embed_sentences=embedder)
    state.stage = Stage.EXTRACT

    # Give the model the sections that carry structures and procedures,
    # not the whole document: it is cheaper and more accurate.
    relevant = [c for c in state.chunks if c.is_procedure] or state.chunks
    payload = "\n\n---\n\n".join(c.text for c in relevant[:40])

    result = await extraction_agent.run(
        f"Title: {document.title}\n\n"
        f"Labels the authors use: {', '.join(document.compound_labels) or 'none found'}\n\n"
        f"Text:\n{payload}"
    )
    state.extraction = result.output

    for compound in state.extraction.compounds:
        if not compound.smiles:
            continue
        normalised = try_normalise(compound.smiles)
        if normalised is None:
            state.notes.append(
                f"could not parse extracted structure for {compound.label!r}"
            )
            continue
        state.structures.append(
            ConfirmedStructure(
                label=compound.label,
                structure=normalised,
                source="model_extraction",
            )
        )

    prefill_author_structures(state, document)

    state.stage = Stage.AWAIT_CONFIRMATION
    return state


def prefill_author_structures(state: AnalysisState, document: ParsedDocument) -> None:
    """Add structures the author wrote out, pre-filled but NOT confirmed.

    Security review L4: auto-confirming text from the manuscript let a
    document skip the human gate. The researcher still clicks to confirm.
    """
    for raw in document.explicit_structures:
        normalised = try_normalise(raw)
        if normalised is None:
            continue
        state.structures.append(
            ConfirmedStructure(
                label="author-supplied",
                structure=normalised,
                source="author_smiles",
            )
        )


def forget_document(state: AnalysisState) -> None:
    """Drop manuscript text and chunks once they're no longer needed (M3)."""
    state.document = None
    state.chunks = []


def confirm_structure(
    state: AnalysisState, *, label: str, smiles: str, confirmed_by: str
) -> AnalysisState:
    """Record a human-confirmed structure.

    Args:
        state: The run state.
        label: The compound label being confirmed.
        smiles: The structure as drawn or corrected by the human.
        confirmed_by: Who confirmed it.

    Returns:
        The state, with that label confirmed.

    Raises:
        ValueError: If the structure cannot be parsed.
    """
    normalised = try_normalise(smiles)
    if normalised is None:
        raise ValueError(f"could not parse confirmed structure: {smiles!r}")

    for existing in state.structures:
        if existing.label == label:
            existing.structure = normalised
            existing.confirmed_by = confirmed_by
            existing.source = "drawn"
            return state

    state.structures.append(
        ConfirmedStructure(
            label=label,
            structure=normalised,
            confirmed_by=confirmed_by,
            source="drawn",
        )
    )
    return state


async def run_search(
    state: AnalysisState,
    store: PriorArtStore,
    *,
    priority_date: date | None = None,
) -> AnalysisState:
    """Search prior art for every confirmed structure.

    Args:
        state: The run state.
        store: The prior-art store.
        priority_date: Cut-off for what counts as prior art. Defaults to the
            filing window's deadline, or today.

    Returns:
        The state, with retrieval results and novelty verdicts.

    Raises:
        RuntimeError: If no structure has been confirmed.
    """
    if not state.confirmed:
        raise RuntimeError(
            "no confirmed structures: a novelty verdict on a machine-read "
            "structure would not be trustworthy. Have the researcher confirm "
            f"{len(state.unconfirmed)} extracted structure(s) first."
        )

    cutoff = priority_date or date.today()
    state.stage = Stage.SEARCH

    for entry in state.confirmed:
        deps = AnalysisDeps(
            store=store,
            priority_date=cutoff,
            submission_id=state.submission_id,
            structure=entry.structure,
        )

        result = await search_prior_art(
            RetrievalRequest(
                question=(
                    f"Is the compound {entry.structure.smiles} "
                    f"(InChIKey {entry.structure.inchikey}) disclosed or "
                    "claimed in any prior art?"
                ),
                structure=entry.structure,
                published_before=cutoff,
                exclude_source_ids=[state.submission_id],
            ),
            store,
        )
        state.retrieval[entry.label] = result

        verdict_run = await novelty_agent.run(
            f"Compound label: {entry.label}\n"
            f"Canonical SMILES: {entry.structure.smiles}\n"
            f"InChIKey: {entry.structure.inchikey}\n"
            f"Murcko scaffold: {entry.structure.murcko_scaffold or '(acyclic)'}\n"
            f"Exact matches already found: "
            f"{[m.record.source_id for m in result.exact_matches] or 'none'}\n\n"
            "Decide whether this compound is new. Search claims for Markush "
            "coverage before concluding anything.",
            deps=deps,
        )
        state.verdicts.append(verdict_run.output)

        strongest = MatchKind.UNRELATED
        reference: str | None = None
        for scored in result.exact_matches + result.hits:
            candidate = try_normalise(scored.record.smiles or "")
            if candidate is None:
                continue
            kind, _ = classify_match(entry.structure, candidate)
            if _RANK[kind] > _RANK[strongest]:
                strongest = kind
                reference = scored.record.source_id

        state.section_3d[entry.label] = assess_3d(
            entry.structure,
            document_text=state.document.full_text if state.document else "",
            strongest_prior_match=strongest,
            prior_match_reference=reference,
        )

    state.stage = Stage.ASSESS
    return state


_RANK: dict[MatchKind, int] = {
    MatchKind.UNRELATED: 0,
    MatchKind.RELATED: 1,
    MatchKind.CLOSE_ANALOGUE: 2,
    MatchKind.SAME_SCAFFOLD: 3,
    MatchKind.STEREO_OR_TAUTOMER: 4,
    MatchKind.EXACT: 5,
}


async def run_report(state: AnalysisState) -> AnalysisState:
    """Write the final report.

    Args:
        state: The run state, after search.

    Returns:
        The state, with `report` set.

    Raises:
        RuntimeError: If called before the filing window was computed.
    """
    if state.filing_window is None:
        raise RuntimeError("filing window must be computed before reporting")

    state.stage = Stage.REPORT
    window = state.filing_window

    verdict_lines = [
        f"- {v.inchikey}: new={v.compound_is_new}, "
        f"confidence={v.confidence.value}, "
        f"exact matches={v.exact_matches or 'none'}, "
        f"gaps={v.search_gaps or 'none stated'}"
        for v in state.verdicts
    ]
    section_lines = [
        f"- {label}: applies={a.applies}, forms={[f.value for f in a.form_changes]}, "
        f"efficacy data present={a.efficacy_data_present}, "
        f"reasons={a.reasons or 'none'}"
        for label, a in state.section_3d.items()
    ]
    citations = sorted(
        {cite for result in state.retrieval.values() for cite in result.citations()}
    )

    run = await report_agent.run(
        f"Filing window:\n"
        f"- urgency: {window.urgency.value}\n"
        f"- India deadline: {window.india_deadline or 'none running'}\n"
        f"- days remaining: {window.days_remaining if window.days_remaining is not None else 'n/a'}\n"
        f"- foreign rights available: {window.foreign_rights_available}\n"
        f"- recommended action: {window.recommended_action}\n\n"
        f"Compound novelty verdicts:\n" + ("\n".join(verdict_lines) or "- none") + "\n\n"
        f"Section 3(d) screening:\n" + ("\n".join(section_lines) or "- none") + "\n\n"
        f"Prior art retrieved: {citations or 'none'}\n\n"
        f"Pipeline notes: {state.notes or 'none'}\n\n"
        "Write the report."
    )
    state.report = run.output
    state.stage = Stage.DONE
    return state


async def cleanup(state: AnalysisState, store: PriorArtStore) -> None:
    """Delete the submission from the index.

    Honours the ephemeral-documents setting: the researcher's unpublished
    text should not outlive the run that needed it.
    """
    from app.config import get_settings

    if get_settings().ephemeral_documents:
        await store.delete_source(state.submission_id)


def needs_human_confirmation(state: AnalysisState) -> bool:
    """True when the run is waiting on structure confirmation."""
    return state.stage is Stage.AWAIT_CONFIRMATION and not state.confirmed


def low_confidence_verdicts(state: AnalysisState) -> list[NoveltyVerdict]:
    """Verdicts a patent agent must look at before anyone relies on them."""
    return [
        v
        for v in state.verdicts
        if v.confidence in {Confidence.LOW, Confidence.CANNOT_TELL}
    ]
