"""A synthesis route, read from a retrosynthesis tool's output.

AiZynthFinder returns a route as nested dictionaries that alternate between
molecule and reaction nodes, with buyable leaves marked `in_stock`. This
module turns one of those into something the rest of the product can use:
steps in the order a chemist would run them, the starting materials, and
how long the longest linear sequence is.

Nothing here does retrosynthesis. It only reads what the tool produced.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

MOL = "mol"
REACTION = "reaction"
UNNAMED = "Unnamed step"


class RouteParseError(ValueError):
    """Raised when a tree is not a route this module understands."""


@dataclass(slots=True)
class Material:
    """A molecule at the bottom of the tree: something you buy, or can't.

    Attributes:
        smiles: The structure, as the search tool wrote it.
        in_stock: Whether the tool's stock files list it as purchasable.
    """

    smiles: str
    in_stock: bool


@dataclass(slots=True)
class RouteStep:
    """One reaction, numbered in the order it is carried out.

    Attributes:
        number: 1 for the first reaction a chemist would run.
        transformation: What the step does, as the tool classified it.
        product: What comes out.
        reactants: What goes in.
        confidence: The tool's own probability for this step, when given.
    """

    number: int
    transformation: str
    product: str
    reactants: list[str]
    confidence: float | None = None

    def to_dict(self) -> dict[str, object]:
        return {
            "number": self.number,
            "transformation": self.transformation,
            "product": self.product,
            "reactants": self.reactants,
            "confidence": self.confidence,
        }


@dataclass(slots=True)
class SynthesisRoute:
    """One complete way of making the target.

    Attributes:
        target: The molecule being made.
        steps: Reactions in the order they are run, forwards.
        starting_materials: The leaves of the tree.
        longest_linear_sequence: Reactions along the deepest branch, which
            is what sets how long the synthesis takes.
        score: The search tool's own score, when it gave one.
    """

    target: str
    steps: list[RouteStep] = field(default_factory=list)
    starting_materials: list[Material] = field(default_factory=list)
    longest_linear_sequence: int = 0
    score: float | None = None

    @property
    def solved(self) -> bool:
        """True when every starting material can actually be bought."""
        return all(material.in_stock for material in self.starting_materials)

    @property
    def missing_materials(self) -> list[Material]:
        """Leaves the tool could not trace back to anything purchasable."""
        return [material for material in self.starting_materials if not material.in_stock]

    def to_dict(self) -> dict[str, object]:
        return {
            "target": self.target,
            "steps": [s.to_dict() for s in self.steps],
            "starting_materials": [{"smiles": m.smiles, "in_stock": m.in_stock} for m in self.starting_materials],
            "longest_linear_sequence": self.longest_linear_sequence,
            "score": self.score,
            "solved": self.solved,
        }


def _children(node: dict[str, Any], kind: str) -> list[dict[str, Any]]:
    return [c for c in node.get("children") or [] if isinstance(c, dict) and c.get("type") == kind]


def _depth(node: dict[str, Any]) -> int:
    reactions = _children(node, REACTION)
    if not reactions:
        return 0
    return max(1 + max((_depth(m) for m in _children(r, MOL)), default=0) for r in reactions)


# AiZynthFinder prefixes a reaction class code, as in "1.7.9 Williamson
# ether synthesis", and writes "0.0 Unrecognized" when it has no name at all.
_CLASS_CODE = re.compile(r"^[\d.]+\s+")
_NO_CLASS = re.compile(r"^[\d.]*\s*unrecognized$", re.I)


def _transformation(reaction: dict[str, Any]) -> str:
    metadata = reaction.get("metadata")
    if isinstance(metadata, dict):
        for key in ("classification", "reaction_class", "name"):
            value = metadata.get(key)
            if not isinstance(value, str) or not value.strip():
                continue
            name = value.strip()
            if _NO_CLASS.match(name):
                # Saying "0.0 Unrecognized" to a chemist is worse than saying
                # nothing: it reads like a result rather than a gap.
                return UNNAMED
            return _CLASS_CODE.sub("", name) or UNNAMED
    return UNNAMED


def _confidence(reaction: dict[str, Any]) -> float | None:
    metadata = reaction.get("metadata")
    if isinstance(metadata, dict):
        for key in ("policy_probability", "probability", "score"):
            value = metadata.get(key)
            if isinstance(value, (int, float)):
                return float(value)
    return None


def parse_route_tree(tree: Any, *, score: float | None = None) -> SynthesisRoute:
    """Read one route tree into a `SynthesisRoute`.

    Args:
        tree: The route, as AiZynthFinder's `routes.dicts` returns it.
        score: The tool's score for this route, if the caller has it.

    Returns:
        The parsed route, with steps ordered forwards.

    Raises:
        RouteParseError: If the tree is not a molecule node with a structure.
    """
    if not isinstance(tree, dict):
        raise RouteParseError("a route must be a dictionary")
    if tree.get("type") != MOL:
        raise RouteParseError("a route must start at the target molecule")
    target = tree.get("smiles")
    if not isinstance(target, str) or not target:
        raise RouteParseError("the target molecule has no structure")

    steps: list[RouteStep] = []
    materials: list[Material] = []

    def walk(node: dict[str, Any]) -> None:
        """Depth first, so the earliest reaction is numbered first."""
        smiles = node.get("smiles")
        if not isinstance(smiles, str) or not smiles:
            raise RouteParseError("a molecule in the route has no structure")

        reactions = _children(node, REACTION)
        if not reactions:
            materials.append(Material(smiles=smiles, in_stock=bool(node.get("in_stock"))))
            return

        for reaction in reactions:
            precursors = _children(reaction, MOL)
            for precursor in precursors:
                walk(precursor)
            steps.append(
                RouteStep(
                    number=len(steps) + 1,
                    transformation=_transformation(reaction),
                    product=smiles,
                    reactants=[str(p.get("smiles")) for p in precursors],
                    confidence=_confidence(reaction),
                )
            )

    walk(tree)

    return SynthesisRoute(
        target=target,
        steps=steps,
        starting_materials=materials,
        longest_linear_sequence=_depth(tree),
        score=score,
    )
