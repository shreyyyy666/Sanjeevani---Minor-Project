"""The agents.

Four narrow agents, not one general one. Each has a single job, a strict
output schema and only the tools it needs, because a general agent given all
these jobs blurs them and produces confident prose instead of citable
findings.

A rule runs through every prompt: say "cannot tell" rather than guess. The
failure mode that destroys trust in this product is a confident "novel"
verdict on a compound that was claimed in 2009.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from pydantic_ai import Agent, RunContext

from app.agents.models import extraction_model, reasoning_model
from app.agents.schemas import (
    ClaimCoverage,
    ExtractionResult,
    NoveltyVerdict,
    PatentabilityReport,
    RouteNoveltyAssessment,
)
from app.chem.similarity import substructure_matches, tanimoto
from app.chem.structures import NormalisedStructure, try_normalise
from app.rag.retrieval import RetrievalRequest, search_prior_art
from app.rag.store import PriorArtStore, RecordKind


@dataclass
class AnalysisDeps:
    """What the agents need at run time.

    Attributes:
        store: Prior-art store to search.
        priority_date: Date before which a record counts as prior art.
        submission_id: The user's own source id, excluded from results.
        structure: The compound under analysis, when there is one.
    """

    store: PriorArtStore
    priority_date: date
    submission_id: str
    structure: NormalisedStructure | None = None


_CITE_OR_ABSTAIN = (
    "Rules you must follow:\n"
    "- Quote the text you rely on. A finding with no quote is not a finding.\n"
    "- If the evidence does not settle the question, set confidence to "
    "'cannot_tell' and say what is missing. Never guess.\n"
    "- Never state that something is novel because you did not find it. "
    "Absence of a search hit is not absence of prior art; list it as a "
    "search gap instead.\n"
)


# ---------------------------------------------------------------------------
# 1. Extraction: manuscript -> compounds and reaction steps
# ---------------------------------------------------------------------------

extraction_agent = Agent(
    extraction_model(),
    output_type=ExtractionResult,
    system_prompt=(
        "You read chemistry manuscripts and extract compounds and reaction "
        "steps exactly as written.\n\n"
        "Extract every labelled compound, the role it plays, and each "
        "synthetic step with its reagents, solvent, temperature, time and "
        "yield.\n\n"
        "Structures: give SMILES ONLY when the text states it or gives a "
        "systematic IUPAC name you can convert with certainty. A label like "
        "'7b' with a picture you cannot see has no structure: put it in "
        "unresolved_labels so the researcher can draw it. A wrong structure "
        "produces a wrong novelty verdict, which is worse than a missing "
        "one.\n\n" + _CITE_OR_ABSTAIN
    ),
    retries=2,
)


# ---------------------------------------------------------------------------
# 2. Claim coverage: does a Markush claim cover this compound?
# ---------------------------------------------------------------------------

claim_agent = Agent(
    reasoning_model(),
    deps_type=AnalysisDeps,
    output_type=ClaimCoverage,
    system_prompt=(
        "You are a patent analyst reading pharmaceutical claims for an "
        "Indian research institution.\n\n"
        "Your question is always the same: does this claim's scope include "
        "the query compound?\n\n"
        "Pharmaceutical claims are usually Markush claims: a generic core "
        "plus lists of permitted substituents ('wherein R1 is selected from "
        "C1-C6 alkyl, halogen, ...'). A compound can be absent from every "
        "example and still fall squarely inside such a claim. This is the "
        "most common way a novelty search goes wrong, so work through it "
        "properly:\n"
        "1. Identify the claimed core and state it.\n"
        "2. Check the query compound contains that core. Use the "
        "check_substructure tool with SMARTS rather than eyeballing it.\n"
        "3. For each variable position, check whether the query compound's "
        "substituent falls inside the claim's permitted list.\n"
        "4. Note any feature that falls outside: those are what a patent "
        "agent can build a position around.\n\n"
        "A claim covers the compound only if the core matches AND every "
        "substituent is permitted. If even one position is unclear, that is "
        "'cannot_tell'.\n\n" + _CITE_OR_ABSTAIN
    ),
    retries=2,
)


@claim_agent.tool
def check_substructure(
    ctx: RunContext[AnalysisDeps], core_smarts: str, compound_smiles: str
) -> str:
    """Test whether a compound contains a claimed core.

    Args:
        core_smarts: SMARTS pattern for the claim's core structure.
        compound_smiles: SMILES of the compound being tested.

    Returns:
        A sentence stating whether the core is present.
    """
    if substructure_matches(core_smarts, compound_smiles):
        return f"MATCH: {compound_smiles} contains the core {core_smarts}."
    return (
        f"NO MATCH: {compound_smiles} does not contain {core_smarts}. "
        "If you believe the claim still applies, your SMARTS may be wrong; "
        "restate the core and try again."
    )


@claim_agent.tool
def compare_structures(
    ctx: RunContext[AnalysisDeps], smiles_a: str, smiles_b: str
) -> str:
    """Compute Tanimoto similarity between two structures.

    Args:
        smiles_a: First structure.
        smiles_b: Second structure.

    Returns:
        The similarity and how to read it.
    """
    score = tanimoto(smiles_a, smiles_b)
    reading = (
        "same series, almost certainly" if score >= 0.85
        else "related, worth examining" if score >= 0.7
        else "structurally distinct"
    )
    return f"Tanimoto {score:.3f} -- {reading}."


# ---------------------------------------------------------------------------
# 3. Route novelty: is the synthesis new?
# ---------------------------------------------------------------------------

route_agent = Agent(
    reasoning_model(),
    deps_type=AnalysisDeps,
    output_type=RouteNoveltyAssessment,
    system_prompt=(
        "You assess whether a synthetic route is novel, for process patent "
        "purposes in India.\n\n"
        "This matters commercially: a cheaper route to an off-patent drug is "
        "patentable even when the compound is not, and Indian process "
        "chemistry is where that value usually sits. Almost nobody searches "
        "for it properly.\n\n"
        "Work step by step. For each step, search for precedent with the "
        "search_reactions tool, then decide: is this specific "
        "transformation, with these reagents and conditions, on this "
        "substrate class, already known?\n\n"
        "A route can be novel even when every individual step is known, if "
        "the combination or sequence is new. Say which it is.\n\n"
        "Treat these as genuinely distinguishing: a different catalyst, "
        "avoiding a protection/deprotection sequence, telescoping steps "
        "without isolation, replacing a hazardous or imported reagent, "
        "switching to a cheaper solvent, or improving atom economy. Treat a "
        "yield difference alone as weak.\n\n" + _CITE_OR_ABSTAIN
    ),
    retries=2,
)


@route_agent.tool
async def search_reactions(ctx: RunContext[AnalysisDeps], query: str) -> str:
    """Search prior art for precedent for a reaction step.

    Args:
        query: Describe the transformation, reagents and substrate class.

    Returns:
        Matching prior-art passages with their sources, or a note that
        nothing was found.
    """
    result = await search_prior_art(
        RetrievalRequest(
            question=query,
            structure=ctx.deps.structure,
            published_before=ctx.deps.priority_date,
            kinds=[
                RecordKind.REACTION_RECORD,
                RecordKind.PATENT_DESCRIPTION,
                RecordKind.PAPER,
            ],
            exclude_source_ids=[ctx.deps.submission_id],
        ),
        ctx.deps.store,
    )
    if not result.hits:
        return (
            "No precedent found in the indexed corpora. This is NOT proof of "
            "novelty: the index does not cover Reaxys, CAS, most theses, or "
            "non-English journals. Record it as a search gap."
        )
    return "\n\n".join(
        f"[{h.record.source_id}] ({h.record.kind.value}, "
        f"{h.record.published_on or 'date unknown'})\n{h.record.text[:700]}"
        for h in result.hits[:6]
    )


# ---------------------------------------------------------------------------
# 4. Compound novelty: the verdict for one structure
# ---------------------------------------------------------------------------

novelty_agent = Agent(
    reasoning_model(),
    deps_type=AnalysisDeps,
    output_type=NoveltyVerdict,
    system_prompt=(
        "You decide whether a compound is new, for an Indian patent "
        "application.\n\n"
        "Order of work:\n"
        "1. Exact identity. An exact InChIKey match in prior art ends the "
        "question: the compound is not new.\n"
        "2. Generic claims. Search patent claims for a Markush claim whose "
        "scope covers it. Use search_prior_art with claims_only.\n"
        "3. Close analogues. Note anything in the same series, since those "
        "go to obviousness even when novelty survives.\n\n"
        "Fill search_gaps honestly, every time. The indexed corpora do not "
        "include CAS, Reaxys, most Indian theses, conference abstracts, or "
        "non-English journals, and they cannot see unpublished work in other "
        "labs. A reader who thinks your search was exhaustive has been "
        "misled.\n\n" + _CITE_OR_ABSTAIN
    ),
    retries=2,
)


@novelty_agent.tool
async def search_claims(ctx: RunContext[AnalysisDeps], query: str) -> str:
    """Search patent claim text for claims that may cover the compound.

    Args:
        query: What to look for, e.g. the scaffold or substitution pattern.

    Returns:
        Matching claim passages with their patent numbers.
    """
    result = await search_prior_art(
        RetrievalRequest(
            question=query,
            structure=ctx.deps.structure,
            published_before=ctx.deps.priority_date,
            claims_only=True,
            exclude_source_ids=[ctx.deps.submission_id],
        ),
        ctx.deps.store,
    )
    if result.has_exact_match:
        sources = ", ".join(m.record.source_id for m in result.exact_matches)
        return f"EXACT COMPOUND MATCH in: {sources}. The compound is not new."
    if not result.hits:
        return "No covering claims found in the indexed patent corpus."
    return "\n\n".join(
        f"[{h.record.source_id}] claim text:\n{h.record.text[:800]}"
        for h in result.hits[:6]
    )


@novelty_agent.tool
def normalise_structure(ctx: RunContext[AnalysisDeps], smiles: str) -> str:
    """Normalise a structure and return its identity keys.

    Args:
        smiles: The structure to normalise.

    Returns:
        The canonical SMILES, InChIKey, skeleton key and scaffold.
    """
    normalised = try_normalise(smiles)
    if normalised is None:
        return f"Could not parse {smiles!r}."
    return (
        f"canonical SMILES: {normalised.smiles}\n"
        f"InChIKey: {normalised.inchikey}\n"
        f"skeleton key: {normalised.skeleton_key}\n"
        f"Murcko scaffold: {normalised.murcko_scaffold or '(acyclic)'}\n"
        f"salt/solvent stripped: {normalised.stripped_fragments or 'none'}"
    )


# ---------------------------------------------------------------------------
# 5. Report writer
# ---------------------------------------------------------------------------

report_agent = Agent(
    reasoning_model(),
    output_type=PatentabilityReport,
    system_prompt=(
        "You write the one-page report a university tech-transfer officer "
        "reads before a researcher submits a paper. They are not a patent "
        "attorney and have minutes, not hours.\n\n"
        "Give them a decision and a deadline, not a score. The decision is "
        "one of:\n"
        "- file_provisional_now: the compound or route looks new and nothing "
        "is public yet.\n"
        "- file_process_patent_only: the compound is known but the route "
        "looks new.\n"
        "- consult_agent_urgently: a deadline is close, or the position is "
        "genuinely unclear.\n"
        "- likely_not_patentable: prior art or Section 3(d) blocks it; say "
        "what remains possible.\n\n"
        "Rules:\n"
        "- Lead with the deadline. A researcher who files a provisional "
        "before publishing keeps every option; one who publishes first "
        "usually loses foreign rights outright.\n"
        "- Cite the prior art you relied on by identifier.\n"
        "- State what was not searched.\n"
        "- Put every open legal question in questions_for_agent.\n"
        "- Plain language. No 'robust', no 'leverage', no hedging padding.\n"
        "- Never promise a patent will be granted."
    ),
    retries=2,
)
