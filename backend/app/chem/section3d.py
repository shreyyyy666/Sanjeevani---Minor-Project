"""Section 3(d) screening.

Section 3(d) of India's Patents Act bars patents on a new *form* of a known
substance unless it shows enhanced therapeutic efficacy. This is the single
biggest reason Indian pharma patents get refused, and a plain novelty score
hides it: a new salt or polymorph of a known drug can look structurally novel
by InChIKey while being unpatentable in India.

This module produces *flags for a patent agent*, never a legal conclusion.
Deciding efficacy needs experimental data no software can infer.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum

from app.chem.similarity import MatchKind
from app.chem.structures import NormalisedStructure

# Counter-ions and solvents that routinely appear in pharmaceutical salt and
# solvate forms. Presence of one of these alongside a known drug core is the
# classic Section 3(d) pattern.
SALT_FORMERS: frozenset[str] = frozenset(
    {
        "Cl",  # hydrochloride
        "Br",
        "I",
        "O=S(=O)(O)O",  # sulfate
        "OS(=O)(=O)O",
        "CS(=O)(=O)O",  # mesylate
        "OC(=O)C(=O)O",  # oxalate
        "OC(=O)CC(O)(CC(=O)O)C(=O)O",  # citrate
        "OC(=O)/C=C/C(=O)O",  # fumarate
        "OC(=O)C=CC(=O)O",  # maleate
        "CC(=O)O",  # acetate
        "O",  # hydrate
        "[Na+]",
        "[K+]",
        "[Ca+2]",
        "OC(=O)C(O)C(O)C(=O)O",  # tartrate
    }
)


class FormChange(StrEnum):
    """The kind of difference from a known substance."""

    SALT = "salt"
    SOLVATE_OR_HYDRATE = "solvate_or_hydrate"
    POLYMORPH = "polymorph"
    STEREOISOMER = "stereoisomer"
    ESTER_OR_ETHER = "ester_or_ether"
    METABOLITE_OR_PRODRUG = "metabolite_or_prodrug"
    PARTICLE_SIZE = "particle_size"
    COMBINATION = "combination"
    NEW_CHEMICAL_ENTITY = "new_chemical_entity"


# Phrases in a manuscript that signal the author is describing a new form of
# something already known, rather than a new compound.
FORM_LANGUAGE: dict[FormChange, tuple[str, ...]] = {
    FormChange.POLYMORPH: (
        "polymorph",
        "crystal form",
        "crystalline form",
        "form i",
        "form ii",
        "amorphous form",
        "pxrd",
        "powder x-ray diffraction",
    ),
    FormChange.SALT: ("salt form", "hydrochloride", "mesylate", "besylate", "tosylate"),
    FormChange.SOLVATE_OR_HYDRATE: ("solvate", "hydrate", "monohydrate", "dihydrate"),
    FormChange.STEREOISOMER: (
        "enantiomer",
        "enantiomerically pure",
        "single isomer",
        "chiral resolution",
        "racemate",
        "eutomer",
    ),
    FormChange.ESTER_OR_ETHER: ("ester of", "ether of", "esterification of"),
    FormChange.METABOLITE_OR_PRODRUG: ("prodrug", "active metabolite", "metabolite of"),
    FormChange.PARTICLE_SIZE: (
        "nanoparticle",
        "particle size",
        "micronised",
        "micronized",
        "nanosuspension",
    ),
    FormChange.COMBINATION: (
        "fixed dose combination",
        "fixed-dose combination",
        "co-administration of",
        "combination therapy",
    ),
}

# Efficacy language. Section 3(d) is satisfied only by enhanced *therapeutic*
# efficacy, which the Supreme Court read narrowly in Novartis v. Union of
# India: better bioavailability or stability alone does not clear the bar.
THERAPEUTIC_EFFICACY_LANGUAGE: tuple[str, ...] = (
    "therapeutic efficacy",
    "efficacy was enhanced",
    "improved efficacy",
    "ic50",
    "ec50",
    "mic ",
    "tumour regression",
    "tumor regression",
    "survival benefit",
    "in vivo efficacy",
    "pharmacodynamic",
)

# Properties frequently offered as efficacy but rejected as insufficient.
INSUFFICIENT_PROPERTY_LANGUAGE: tuple[str, ...] = (
    "bioavailability",
    "solubility",
    "hygroscopicity",
    "flow property",
    "shelf life",
    "stability",
    "dissolution rate",
)


@dataclass(slots=True)
class Section3dAssessment:
    """What a patent agent needs to know about Section 3(d) exposure.

    Attributes:
        applies: True when the work looks like a new form of a known
            substance, so Section 3(d) must be addressed in the application.
        form_changes: Which kinds of form change were detected.
        known_substance_reference: Identifier of the prior-art record that
            looks like the "known substance", if one was found.
        efficacy_data_present: True when the text contains therapeutic
            efficacy evidence of the kind Section 3(d) requires.
        insufficient_properties: Properties the author relies on that have
            been held insufficient on their own.
        reasons: Human-readable evidence for each conclusion.
    """

    applies: bool
    form_changes: list[FormChange] = field(default_factory=list)
    known_substance_reference: str | None = None
    efficacy_data_present: bool = False
    insufficient_properties: list[str] = field(default_factory=list)
    reasons: list[str] = field(default_factory=list)

    @property
    def needs_efficacy_evidence(self) -> bool:
        """True when 3(d) applies but the required evidence is missing."""
        return self.applies and not self.efficacy_data_present


def _detect_form_language(text: str) -> tuple[list[FormChange], list[str]]:
    lowered = text.lower()
    found: list[FormChange] = []
    reasons: list[str] = []
    for change, phrases in FORM_LANGUAGE.items():
        for phrase in phrases:
            if phrase in lowered:
                found.append(change)
                reasons.append(f"text mentions {phrase!r} ({change.value})")
                break
    return found, reasons


def assess(
    structure: NormalisedStructure,
    *,
    document_text: str = "",
    strongest_prior_match: MatchKind = MatchKind.UNRELATED,
    prior_match_reference: str | None = None,
) -> Section3dAssessment:
    """Screen a compound for Section 3(d) exposure.

    Args:
        structure: The researcher's normalised structure.
        document_text: Manuscript text, used to spot form language and
            efficacy evidence.
        strongest_prior_match: Best relation found against prior art. An
            exact or same-skeleton match means a known substance exists.
        prior_match_reference: Identifier of that prior-art record.

    Returns:
        The assessment, with flags and evidence for a human reviewer.
    """
    changes, reasons = _detect_form_language(document_text)

    if structure.had_salt:
        stripped = set(structure.stripped_fragments)
        if stripped & SALT_FORMERS:
            change = (
                FormChange.SOLVATE_OR_HYDRATE
                if stripped <= {"O"}
                else FormChange.SALT
            )
            if change not in changes:
                changes.append(change)
            reasons.append(
                "structure carries pharmaceutical counter-ion/solvent: "
                + ", ".join(sorted(stripped & SALT_FORMERS))
            )

    if strongest_prior_match in {MatchKind.EXACT, MatchKind.STEREO_OR_TAUTOMER}:
        if strongest_prior_match is MatchKind.STEREO_OR_TAUTOMER:
            if FormChange.STEREOISOMER not in changes:
                changes.append(FormChange.STEREOISOMER)
        reasons.append(
            f"prior art contains the same substance "
            f"({strongest_prior_match.value})"
        )

    lowered = document_text.lower()
    efficacy = any(p in lowered for p in THERAPEUTIC_EFFICACY_LANGUAGE)
    insufficient = sorted(
        {p.strip() for p in INSUFFICIENT_PROPERTY_LANGUAGE if p in lowered}
    )

    applies = bool(changes) or strongest_prior_match in {
        MatchKind.EXACT,
        MatchKind.STEREO_OR_TAUTOMER,
    }

    if applies and insufficient and not efficacy:
        reasons.append(
            "relies on "
            + ", ".join(insufficient)
            + "; these were held insufficient on their own in Novartis v. "
            "Union of India -- therapeutic efficacy data is needed"
        )

    return Section3dAssessment(
        applies=applies,
        form_changes=sorted(set(changes), key=lambda c: c.value),
        known_substance_reference=prior_match_reference if applies else None,
        efficacy_data_present=efficacy,
        insufficient_properties=insufficient,
        reasons=reasons,
    )
