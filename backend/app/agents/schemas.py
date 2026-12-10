"""Structured outputs for the agents.

Every model output is a validated Pydantic model, and every judgement
carries two things: the evidence it rests on, and a confidence. A patent
agent must be able to see why the system said what it said, and an
unsupported claim of novelty is worse than no answer.
"""

from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field


class Confidence(StrEnum):
    """How much weight a human should give a judgement."""

    HIGH = "high"  # direct textual evidence
    MEDIUM = "medium"  # inference from related evidence
    LOW = "low"  # weak signal; human must check
    CANNOT_TELL = "cannot_tell"  # evidence insufficient; say so, do not guess


class ExtractedCompound(BaseModel):
    """A compound the model found in the manuscript."""

    model_config = ConfigDict(extra="forbid")

    label: str = Field(description="The paper's own label, e.g. '7b' or '12'.")
    name: str | None = Field(
        default=None, description="Chemical name as written, if given."
    )
    smiles: str | None = Field(
        default=None,
        description=(
            "SMILES, only if stated in the text or unambiguously derivable "
            "from a systematic name. Never guess a structure."
        ),
    )
    role: str = Field(
        default="unknown",
        description=(
            "starting_material, intermediate, target, reagent, catalyst, "
            "solvent or unknown."
        ),
    )
    is_novel_claim: bool = Field(
        default=False,
        description="True when the authors present this compound as new.",
    )
    evidence: str = Field(
        default="", description="Quote from the text supporting this entry."
    )


class ReactionStep(BaseModel):
    """One step of a synthetic route."""

    model_config = ConfigDict(extra="forbid")

    step_number: int
    substrate_labels: list[str] = Field(default_factory=list)
    product_label: str | None = None
    reagents: list[str] = Field(default_factory=list)
    solvent: str | None = None
    temperature_c: float | None = None
    time_hours: float | None = None
    yield_percent: float | None = None
    transformation: str = Field(
        default="",
        description="The bond-forming or functional-group change, in a few words.",
    )
    evidence: str = ""


class ExtractionResult(BaseModel):
    """Everything extracted from one manuscript."""

    model_config = ConfigDict(extra="forbid")

    compounds: list[ExtractedCompound] = Field(default_factory=list)
    steps: list[ReactionStep] = Field(default_factory=list)
    target_labels: list[str] = Field(
        default_factory=list,
        description="Labels of the compounds the work is actually about.",
    )
    known_drug_mentioned: str | None = Field(
        default=None,
        description=(
            "Name of an existing approved drug the work is a form or "
            "analogue of, if the text identifies one. Drives Section 3(d)."
        ),
    )
    unresolved_labels: list[str] = Field(
        default_factory=list,
        description=(
            "Labels whose structure could not be determined from the text. "
            "These need the researcher to draw them."
        ),
    )


class ClaimCoverage(BaseModel):
    """Whether one patent claim covers the query compound.

    This is the Markush problem: a claim to 'a compound of formula I' can
    cover millions of structures, and exact-match search never sees it.
    """

    model_config = ConfigDict(extra="forbid")

    patent_number: str
    covers_compound: bool = Field(
        description="True when the claim's scope appears to include it."
    )
    confidence: Confidence
    claim_number: str | None = None
    core_description: str = Field(
        default="",
        description="The claimed core structure, in words or as SMARTS.",
    )
    substituent_conflicts: list[str] = Field(
        default_factory=list,
        description=(
            "Positions where the query compound's substituent falls inside "
            "the claim's list, with the claim's wording."
        ),
    )
    escape_routes: list[str] = Field(
        default_factory=list,
        description=(
            "Features of the query compound that may fall OUTSIDE the claim, "
            "which a patent agent could build a position around."
        ),
    )
    reasoning: str = ""
    quoted_claim_text: str = Field(
        default="",
        description="The claim language relied on. Required when covers_compound.",
    )


class RouteNoveltyAssessment(BaseModel):
    """Whether the synthetic route looks new.

    India's real strength is process chemistry, and process novelty is
    checked far less often than compound novelty, so this is where the
    product finds most of its wins.
    """

    model_config = ConfigDict(extra="forbid")

    route_is_novel: bool
    confidence: Confidence
    novel_steps: list[int] = Field(
        default_factory=list,
        description="Step numbers that appear to have no precedent.",
    )
    precedented_steps: list[int] = Field(default_factory=list)
    closest_prior_routes: list[str] = Field(
        default_factory=list,
        description="Source identifiers of the closest known routes.",
    )
    distinguishing_features: list[str] = Field(
        default_factory=list,
        description=(
            "What makes this route different: reagent, catalyst, step count, "
            "avoided protection, telescoped steps, solvent change."
        ),
    )
    advantages_claimed: list[str] = Field(
        default_factory=list,
        description="Advantages the authors assert, e.g. fewer steps, no column.",
    )
    reasoning: str = ""


class NoveltyVerdict(BaseModel):
    """The compound-novelty conclusion for one structure."""

    model_config = ConfigDict(extra="forbid")

    inchikey: str
    compound_is_new: bool = Field(
        description="False when prior art discloses this exact compound."
    )
    confidence: Confidence
    exact_matches: list[str] = Field(
        default_factory=list,
        description="Sources disclosing the identical compound.",
    )
    covering_claims: list[ClaimCoverage] = Field(default_factory=list)
    closest_analogues: list[str] = Field(default_factory=list)
    reasoning: str = ""
    search_gaps: list[str] = Field(
        default_factory=list,
        description=(
            "What was NOT searched and could overturn this: non-indexed "
            "databases, theses, non-English journals, unpublished work."
        ),
    )


class PatentabilityReport(BaseModel):
    """The deliverable a tech-transfer office reads.

    Deliberately not a score. The decision is binary and time-bound: file a
    provisional before disclosing, or do not.
    """

    model_config = ConfigDict(extra="forbid")

    recommendation: str = Field(
        description=(
            "file_provisional_now, file_process_patent_only, "
            "consult_agent_urgently, or likely_not_patentable."
        )
    )
    headline: str = Field(description="One sentence a busy reader can act on.")
    compound_novelty: NoveltyVerdict | None = None
    route_novelty: RouteNoveltyAssessment | None = None
    section_3d_applies: bool = False
    section_3d_note: str = ""
    deadline_note: str = Field(
        default="", description="The filing window, in plain language."
    )
    prior_art_cited: list[str] = Field(default_factory=list)
    questions_for_agent: list[str] = Field(
        default_factory=list,
        description="What a registered patent agent must resolve.",
    )
    disclaimer: str = Field(
        default=(
            "This is a prior-art search aid, not a legal opinion. A "
            "registered Indian patent agent must review it before you rely "
            "on it or disclose the work."
        )
    )
