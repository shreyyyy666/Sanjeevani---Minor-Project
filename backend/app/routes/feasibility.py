"""Can this route actually be run?

A retrosynthesis tool answers "is there a path on paper". This answers the
question a tech transfer office asks next: how long is it, can the starting
materials be bought, and which steps need care.

Two things it deliberately does not do:

* It does not price the route. We hold no supplier data for India, so
  `local_sourcing` stays "unknown" rather than implying an answer.
* It does not decide anything. A chemist reads the report; the verdict is a
  way of sorting routes, not a permission to run one.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum

from app.routes.hazards import screen
from app.routes.tree import SynthesisRoute

# Beyond this many steps a route stops being a side project for a lab.
DIFFICULT_STEPS = 7


class FeasibilityVerdict(StrEnum):
    """How the route looks, at a glance."""

    ALREADY_AVAILABLE = "already_available"
    MAKEABLE = "makeable"
    DIFFICULT = "difficult"
    INCOMPLETE = "incomplete"


@dataclass(frozen=True, slots=True)
class Hazard:
    """A structure in the route that needs careful handling."""

    smiles: str
    rule: str
    reason: str


@dataclass(slots=True)
class FeasibilityReport:
    """What the workspace shows under a route.

    Attributes:
        verdict: The one word summary.
        steps: Reactions in the longest linear sequence.
        materials_in_stock: True when every leaf can be bought.
        hazards: Structures needing special handling.
        confidence: 0 to 1. How much weight to give the verdict, given step
            count, missing materials and the search tool's own score.
        local_sourcing: Always "unknown" today. We have no Indian supplier
            data, and guessing would be worse than saying so.
        reasons: Why the verdict came out that way.
        caveats: What the reader must not conclude from this.
    """

    verdict: FeasibilityVerdict
    steps: int
    materials_in_stock: bool
    hazards: list[Hazard] = field(default_factory=list)
    confidence: float = 0.0
    local_sourcing: str = "unknown"
    reasons: list[str] = field(default_factory=list)
    caveats: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, object]:
        return {
            "verdict": self.verdict.value,
            "steps": self.steps,
            "materials_in_stock": self.materials_in_stock,
            "hazards": [{"smiles": h.smiles, "rule": h.rule, "reason": h.reason} for h in self.hazards],
            "confidence": self.confidence,
            "local_sourcing": self.local_sourcing,
            "reasons": self.reasons,
            "caveats": self.caveats,
        }


BASE_CAVEATS = (
    "A chemist must read the route before anyone runs it. This is a screen, not a procedure.",
    "Availability and price in India are not checked: we hold no supplier data, so sourcing is unknown.",
    "Hazard flags cover common reactive groups only. They are not a safety assessment.",
)


def _structures(route: SynthesisRoute) -> list[str]:
    """Every distinct structure in the route, products and precursors."""
    seen: list[str] = []
    for smiles in [route.target, *(m.smiles for m in route.starting_materials)]:
        if smiles not in seen:
            seen.append(smiles)
    for step in route.steps:
        for smiles in [step.product, *step.reactants]:
            if smiles not in seen:
                seen.append(smiles)
    return seen


def assess_route(route: SynthesisRoute, *, steps_override: int | None = None) -> FeasibilityReport:
    """Judge one route.

    Args:
        route: The parsed route.
        steps_override: Use this step count instead of the route's own. For
            a route a researcher described themselves, where the tree is
            only part of the picture.

    Returns:
        The report. Never raises: a route that cannot be judged comes back
        as `INCOMPLETE` with the reason.
    """
    steps = route.longest_linear_sequence if steps_override is None else steps_override
    in_stock = route.solved

    hazards = [
        Hazard(smiles=smiles, rule=rule.key, reason=rule.reason)
        for smiles in _structures(route)
        for rule in screen(smiles)
    ]

    reasons: list[str] = []
    if steps == 0 and in_stock and not route.steps:
        verdict = FeasibilityVerdict.ALREADY_AVAILABLE
        reasons.append("The target is already purchasable, so there is nothing to synthesise.")
    elif not in_stock:
        verdict = FeasibilityVerdict.INCOMPLETE
        missing = ", ".join(m.smiles for m in route.missing_materials[:3])
        reasons.append(
            f"{len(route.missing_materials)} starting material(s) could not be traced to anything "
            f"purchasable: {missing}."
        )
    elif steps >= DIFFICULT_STEPS:
        verdict = FeasibilityVerdict.DIFFICULT
        reasons.append(f"{steps} steps in the longest linear sequence, which is a long campaign for one lab.")
    else:
        verdict = FeasibilityVerdict.MAKEABLE
        reasons.append(f"{steps} step(s), and every starting material is purchasable.")

    if hazards:
        reasons.append(
            f"{len(hazards)} structure(s) need careful handling: "
            + ", ".join(sorted({h.rule.replace('_', ' ') for h in hazards}))
            + "."
        )

    # Confidence falls with length, with anything missing, and with hazards,
    # and rises towards the search tool's own score when it gave one.
    confidence = 1.0
    confidence -= min(0.5, 0.07 * max(0, steps - 1))
    if not in_stock:
        confidence -= 0.4
    confidence -= min(0.15, 0.05 * len(hazards))
    if route.score is not None:
        confidence = (confidence + max(0.0, min(1.0, route.score))) / 2

    return FeasibilityReport(
        verdict=verdict,
        steps=steps,
        materials_in_stock=in_stock,
        hazards=hazards,
        confidence=round(max(0.0, min(1.0, confidence)), 3),
        local_sourcing="unknown",
        reasons=reasons,
        caveats=list(BASE_CAVEATS),
    )
