"""Hazard screening for the structures in a route.

A short list of functional groups that decide whether a step needs special
handling, written as SMARTS so it works on any structure without a lookup
table. This is a screen, not a safety assessment: it points a chemist at
the steps worth reading twice.

It says nothing about toxicity, which depends on exposure route and dose,
and nothing about whether a reagent can be obtained in India.
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache

from rdkit import Chem


@dataclass(frozen=True, slots=True)
class HazardRule:
    """One pattern worth flagging.

    Attributes:
        key: Short identifier, used in reports.
        smarts: The pattern.
        reason: Why it matters, in a chemist's terms.
        minimum: How many matches before it counts. Two nitro groups on one
            ring is a different proposition from one.
    """

    key: str
    smarts: str
    reason: str
    minimum: int = 1


RULES: tuple[HazardRule, ...] = (
    HazardRule(
        "phosphoryl_halide",
        "[PX4](=O)([F,Cl,Br,I])",
        "Reacts violently with water and releases HCl. Needs dry glassware and quenching into ice.",
    ),
    HazardRule(
        "thionyl_halide",
        "[SX3](=O)[F,Cl,Br,I]",
        "Moisture sensitive and releases SO2 and HCl. Needs a well vented hood.",
    ),
    HazardRule(
        "acyl_halide",
        "[CX3](=O)[F,Cl,Br,I]",
        "Corrosive and moisture sensitive; fumes in air.",
    ),
    HazardRule(
        "organic_azide",
        "[NX2,NX3]=[N+]=[N-]",
        "Azides can detonate on shock or heating, especially when low in carbon.",
    ),
    HazardRule(
        "diazonium",
        "[N+]#N",
        "Diazonium salts are shock sensitive when dry. Keep in solution and cold.",
    ),
    HazardRule(
        "peroxide",
        "[OX2][OX2]",
        "Peroxides are explosive and build up on standing. Test before distilling.",
    ),
    HazardRule(
        "isocyanate",
        "[NX2]=C=O",
        "A potent respiratory sensitiser. Needs containment and health surveillance.",
    ),
    HazardRule(
        "inorganic_cyanide",
        "[C-]#N",
        "Releases HCN on contact with acid. Needs a cyanide protocol and an antidote kit.",
    ),
    HazardRule(
        "polynitro",
        "[$([NX3](=O)=O),$([NX3+](=O)[O-])]",
        "Two or more nitro groups on one molecule is an explosive hazard.",
        minimum=2,
    ),
)


@lru_cache(maxsize=256)
def _pattern(smarts: str) -> Chem.Mol | None:
    return Chem.MolFromSmarts(smarts)


def screen(smiles: str) -> list[HazardRule]:
    """Return every rule the structure matches.

    Args:
        smiles: The structure to screen.

    Returns:
        Matching rules, in the order they are declared. An unparseable
        structure returns nothing rather than raising: hazard screening
        must never be the thing that fails a report.
    """
    mol = Chem.MolFromSmiles(smiles)
    if mol is None:
        return []

    matched: list[HazardRule] = []
    for rule in RULES:
        pattern = _pattern(rule.smarts)
        if pattern is None:
            continue
        hits = mol.GetSubstructMatches(pattern)
        if len(hits) >= rule.minimum:
            matched.append(rule)
    return matched
