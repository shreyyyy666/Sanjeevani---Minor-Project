"""Find the molecules in a manuscript, offline.

Three sources, in order of certainty:

1. **SMILES / InChI written out in the text.** Unambiguous.
2. **Chemical names**, converted to structures by OPSIN, which runs locally
   on the JVM. Nothing is sent anywhere.
3. **Labels** such as "3a" or "7b". A label is not a structure: when its
   structure is only in a figure, the label is reported as unresolved so the
   researcher can draw it.

Precision over recall. OPSIN refuses ordinary prose (measured: of 100 common
words in scientific writing, the only ones it parsed were "nitrogen",
"argon" and "water", all single atoms, which this module drops). So a
detection here is worth trusting, while a missed one is caught at the
confirmation step, where a human checks the list anyway.
"""

from __future__ import annotations

import re
import warnings
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from enum import StrEnum

from app.chem.structures import NormalisedStructure, try_normalise

# Longest multi-word name considered, e.g. "tert-butyl alcohol".
MAX_NAME_WORDS = 3
# Upper bound on names sent to OPSIN in one pass, so a huge paste can't hang
# the worker. Beyond this the text is truncated and `truncated` is set.
MAX_CANDIDATES = 6000


class DetectionSource(StrEnum):
    """How a structure was established."""

    SMILES = "smiles"
    INCHI = "inchi"
    NAME = "name"


@dataclass(slots=True)
class DetectedMolecule:
    """One molecule found in the text.

    Attributes:
        name: Exactly the text that was recognised, so `text[start:end]`
            returns it unchanged.
        smiles: Canonical SMILES of the normalised parent.
        inchikey: Identity key. Detections are merged on this.
        source: How the structure was established.
        start: Index of the first mention in the text.
        end: End index of the first mention.
        evidence: The surrounding phrase, for the researcher to check.
        label: The paper's own label, when one follows the name, e.g. "3a".
        mentions: How many times it appears.
        formula: Molecular formula.
        heavy_atoms: Heavy atom count.
    """

    name: str
    smiles: str
    inchikey: str
    source: DetectionSource
    start: int
    end: int
    evidence: str
    label: str | None = None
    mentions: int = 1
    formula: str = ""
    heavy_atoms: int = 0

    def to_dict(self) -> dict[str, object]:
        return {
            "name": self.name,
            "smiles": self.smiles,
            "inchikey": self.inchikey,
            "source": self.source.value,
            "start": self.start,
            "end": self.end,
            "evidence": self.evidence,
            "label": self.label,
            "mentions": self.mentions,
            "formula": self.formula,
            "heavy_atoms": self.heavy_atoms,
        }


@dataclass(slots=True)
class DetectionResult:
    """What one pass over the text found.

    Attributes:
        molecules: Detected molecules, in order of first mention.
        unresolved_labels: Labels with no structure in the text. These need
            the researcher to draw them.
        name_resolution: False when OPSIN could not run (no Java), in which
            case only explicit structures were found.
        truncated: True when the text was longer than one pass allows.
    """

    molecules: list[DetectedMolecule] = field(default_factory=list)
    unresolved_labels: list[str] = field(default_factory=list)
    name_resolution: bool = True
    truncated: bool = False

    def to_dict(self) -> dict[str, object]:
        return {
            "molecules": [m.to_dict() for m in self.molecules],
            "unresolved_labels": self.unresolved_labels,
            "name_resolution": self.name_resolution,
            "truncated": self.truncated,
        }


# ---------------------------------------------------------------------------
# Patterns
# ---------------------------------------------------------------------------

# A structure written out. The SMILES branch needs a cue word, because a bare
# SMILES string is indistinguishable from an abbreviation.
_EXPLICIT = re.compile(
    r"(?:SMILES|canonical\s+SMILES)\s*[:=]\s*(?P<smiles>\S+)"
    r"|(?P<inchi>InChI=1S?/[^\s,;]+)",
    re.I,
)

# A run of non-space text starting with a letter or digit.
_TOKEN = re.compile(r"[A-Za-z0-9][^\s]*")

# Compound labels: 3a, 7b, 12. A bare number is too ambiguous to be a label,
# so a standalone label needs a letter suffix; in brackets or after a cue
# word, a number alone is enough.
_LABEL_BRACKETED = re.compile(r"\(\s*(\d{1,3}[a-z]?)\s*\)")
_LABEL_CUED = re.compile(
    r"\b(?:compound|cmpd|intermediate|product|target|titled?)s?\s+(\d{1,3}[a-z]?)\b", re.I
)
_LABEL_BARE = re.compile(r"\b(\d{1,3}[a-z])\b")
# A label written right after a name, e.g. "4-chloroquinazoline (3a)".
_TRAILING_LABEL = re.compile(r"\s*\(\s*(\d{1,3}[a-z]?)\s*\)")

# Words that start or end an English phrase and never a chemical name. Only
# used to keep the candidate list small; OPSIN is what actually decides.
_STOPWORDS = frozenset(
    """a an and are as at be been but by can for from had has have in into is it its
    not of on or our over per so than that the their then there these they this to
    under up was were when which while with without were also more most any all""".split()
)

_PUNCTUATION_TAIL = ".,;:!?"


def _trim(text: str, start: int, end: int) -> tuple[int, int]:
    """Drop trailing punctuation and unbalanced closing brackets from a span."""
    while end > start and text[end - 1] in _PUNCTUATION_TAIL:
        end -= 1
    while end > start and text[end - 1] in ")]":
        closing = text[end - 1]
        opening = "(" if closing == ")" else "["
        span = text[start:end]
        if span.count(opening) >= span.count(closing):
            break
        end -= 1
    return start, end


def _tokens(text: str) -> list[tuple[int, int]]:
    spans: list[tuple[int, int]] = []
    for match in _TOKEN.finditer(text):
        start, end = _trim(text, match.start(), match.end())
        if end > start:
            spans.append((start, end))
    return spans


def _candidates(text: str, blocked: Sequence[tuple[int, int]]) -> list[tuple[int, int]]:
    """Spans of the text that might be a chemical name.

    Multi-word spans are only built across a single space, so the candidate
    is always exactly the text it covers.
    """
    spans = _tokens(text)
    out: list[tuple[int, int]] = []

    for i, (start, _) in enumerate(spans):
        for length in range(1, MAX_NAME_WORDS + 1):
            j = i + length - 1
            if j >= len(spans):
                break
            if length > 1 and text[spans[j - 1][1] : spans[j][0]] != " ":
                break
            end = spans[j][1]
            name = text[start:end]
            if len(name) < 4 or not any(c.isalpha() for c in name):
                continue
            if length == 1 and name.lower() in _STOPWORDS:
                continue
            if any(start < b_end and b_start < end for b_start, b_end in blocked):
                continue
            out.append((start, end))
    return out


def _evidence(text: str, start: int, end: int, window: int = 110) -> str:
    """The phrase around a mention, cleaned up for display."""
    left = max(0, start - window)
    right = min(len(text), end + window)
    # Prefer to start after a sentence end or newline inside the window.
    boundary = max(text.rfind(". ", left, start), text.rfind("\n", left, start))
    if boundary != -1:
        left = boundary + 1
    snippet = text[left:right].strip()
    return " ".join(snippet.split())


# ---------------------------------------------------------------------------
# Name resolution (OPSIN)
# ---------------------------------------------------------------------------

_NAME_CACHE: dict[str, str] = {}


def _resolve_names(names: Sequence[str]) -> tuple[dict[str, str], bool]:
    """Convert chemical names to SMILES with OPSIN.

    Args:
        names: Candidate names, already deduplicated.

    Returns:
        A (name -> SMILES) map of the ones that parsed, and whether OPSIN
        was available at all.
    """
    pending = [n for n in names if n not in _NAME_CACHE]
    if pending:
        try:
            from py2opsin import py2opsin
        except ImportError:
            return ({n: s for n in names if (s := _NAME_CACHE.get(n))}, False)

        try:
            with warnings.catch_warnings():
                # OPSIN warns once per unparseable name; that is the normal
                # case here, since most candidates are ordinary words.
                warnings.simplefilter("ignore")
                output = py2opsin(pending)
        except Exception:
            # No JVM, or OPSIN failed to start.
            return ({n: s for n in names if (s := _NAME_CACHE.get(n))}, False)

        if isinstance(output, str):
            output = [output]
        for name, smiles in zip(pending, output, strict=False):
            _NAME_CACHE[name] = smiles or ""

    return ({n: s for n in names if (s := _NAME_CACHE.get(n))}, True)


# ---------------------------------------------------------------------------
# Detection
# ---------------------------------------------------------------------------


@dataclass(slots=True)
class _Hit:
    start: int
    end: int
    name: str
    source: DetectionSource
    structure: NormalisedStructure


def _explicit_hits(text: str) -> list[_Hit]:
    hits: list[_Hit] = []
    for match in _EXPLICIT.finditer(text):
        raw = match.group("smiles") or match.group("inchi")
        if not raw:
            continue
        source = DetectionSource.SMILES if match.group("smiles") else DetectionSource.INCHI
        start = match.start("smiles") if match.group("smiles") else match.start("inchi")
        start, end = _trim(text, start, start + len(raw))
        structure = try_normalise(text[start:end])
        if structure is None or structure.is_single_atom:
            continue
        hits.append(_Hit(start, end, text[start:end], source, structure))
    return hits


def _name_hits(text: str, blocked: Sequence[tuple[int, int]]) -> tuple[list[_Hit], bool, bool]:
    spans = _candidates(text, blocked)
    truncated = len(spans) > MAX_CANDIDATES
    if truncated:
        spans = spans[:MAX_CANDIDATES]

    unique = sorted({text[s:e] for s, e in spans})
    resolved, available = _resolve_names(unique)
    if not resolved:
        return [], available, truncated

    structures: dict[str, NormalisedStructure] = {}
    for name, smiles in resolved.items():
        structure = try_normalise(smiles)
        # Single atoms and simple salts reduce to one heavy atom: nitrogen,
        # water, brine. They are not what the researcher means by a molecule.
        if structure is not None and not structure.is_single_atom:
            structures[name] = structure

    hits = [
        _Hit(s, e, text[s:e], DetectionSource.NAME, structures[text[s:e]])
        for s, e in spans
        if text[s:e] in structures
    ]
    return hits, available, truncated


def _longest_non_overlapping(hits: Iterable[_Hit]) -> list[_Hit]:
    """Keep the leftmost, longest match and drop anything it covers."""
    ordered = sorted(hits, key=lambda h: (h.start, -(h.end - h.start)))
    kept: list[_Hit] = []
    reached = -1
    for hit in ordered:
        if hit.start >= reached:
            kept.append(hit)
            reached = hit.end
    return kept


def _labels_in(text: str, covered: Sequence[tuple[int, int]]) -> set[str]:
    found: set[str] = set()
    for pattern in (_LABEL_BRACKETED, _LABEL_CUED, _LABEL_BARE):
        for match in pattern.finditer(text):
            start, end = match.span(1)
            if any(start < c_end and c_start < end for c_start, c_end in covered):
                continue
            found.add(match.group(1).lower())
    return found


def detect_molecules(text: str) -> DetectionResult:
    """Find every molecule in a piece of manuscript text.

    Args:
        text: Plain text from a manuscript, or any prose.

    Returns:
        The molecules found, merged by identity and ordered by first
        mention, plus the labels that still need a structure.
    """
    if not text or not text.strip():
        return DetectionResult()

    explicit = _explicit_hits(text)
    blocked = [(h.start, h.end) for h in explicit]
    named, available, truncated = _name_hits(text, blocked)

    hits = _longest_non_overlapping([*explicit, *named])

    merged: dict[str, DetectedMolecule] = {}
    for hit in hits:
        existing = merged.get(hit.structure.inchikey)
        if existing is not None:
            existing.mentions += 1
            if existing.label is None:
                existing.label = _label_after(text, hit.end)
            continue

        merged[hit.structure.inchikey] = DetectedMolecule(
            name=hit.name,
            smiles=hit.structure.smiles,
            inchikey=hit.structure.inchikey,
            source=hit.source,
            start=hit.start,
            end=hit.end,
            evidence=_evidence(text, hit.start, hit.end),
            label=_label_after(text, hit.end),
            formula=hit.structure.formula,
            heavy_atoms=0 if hit.structure.is_single_atom else _heavy_atoms(hit.structure),
        )

    molecules = sorted(merged.values(), key=lambda m: m.start)
    attached = {m.label for m in molecules if m.label}
    unresolved = sorted(_labels_in(text, [(h.start, h.end) for h in hits]) - attached)

    return DetectionResult(
        molecules=molecules,
        unresolved_labels=unresolved,
        name_resolution=available,
        truncated=truncated,
    )


def _label_after(text: str, end: int) -> str | None:
    """The label written just after a name, as in "aniline (3a)"."""
    match = _TRAILING_LABEL.match(text, end)
    return match.group(1).lower() if match else None


def _heavy_atoms(structure: NormalisedStructure) -> int:
    from rdkit import Chem

    mol = Chem.MolFromSmiles(structure.smiles)
    return mol.GetNumHeavyAtoms() if mol is not None else 0
