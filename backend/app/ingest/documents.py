"""Document ingestion.

Takes a manuscript (PDF, or text pasted in) and turns it into sections plus
the chemical entities mentioned in them. Supporting information matters as
much as the main text: the experimental procedures that decide route novelty
usually live there.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from enum import StrEnum
from pathlib import Path


class SectionKind(StrEnum):
    """Why a section matters to the analysis.

    Different sections answer different questions, so retrieval is filtered
    by this rather than searching the whole document uniformly.
    """

    TITLE = "title"
    ABSTRACT = "abstract"
    INTRODUCTION = "introduction"
    RESULTS = "results"
    DISCUSSION = "discussion"
    EXPERIMENTAL = "experimental"  # decides route novelty
    SCHEME_CAPTION = "scheme_caption"  # reaction steps
    TABLE = "table"
    REFERENCES = "references"
    SUPPORTING_INFO = "supporting_info"
    OTHER = "other"


# Heading patterns, ordered so that more specific ones win.
_HEADING_PATTERNS: tuple[tuple[SectionKind, re.Pattern[str]], ...] = (
    (
        SectionKind.EXPERIMENTAL,
        re.compile(
            r"^\s*(?:\d+\.?\s*)?(experimental(?:\s+section|\s+procedures?)?|"
            r"materials\s+and\s+methods|general\s+procedure|synthesis\s+of|"
            r"synthetic\s+procedures?)\b",
            re.I,
        ),
    ),
    (
        SectionKind.SUPPORTING_INFO,
        re.compile(
            r"^\s*(supporting\s+information|supplementary\s+(?:material|"
            r"information|data))\b",
            re.I,
        ),
    ),
    (
        SectionKind.ABSTRACT,
        re.compile(r"^\s*(abstract|graphical\s+abstract|summary)\b", re.I),
    ),
    (
        SectionKind.INTRODUCTION,
        re.compile(r"^\s*(?:\d+\.?\s*)?introduction\b", re.I),
    ),
    (
        SectionKind.RESULTS,
        re.compile(r"^\s*(?:\d+\.?\s*)?results?(?:\s+and\s+discussion)?\b", re.I),
    ),
    (
        SectionKind.DISCUSSION,
        re.compile(r"^\s*(?:\d+\.?\s*)?(discussion|conclusions?)\b", re.I),
    ),
    (
        SectionKind.REFERENCES,
        re.compile(r"^\s*(references|bibliography|notes\s+and\s+references)\b", re.I),
    ),
    (
        SectionKind.SCHEME_CAPTION,
        re.compile(r"^\s*(scheme|figure|fig\.)\s*\d+", re.I),
    ),
    (SectionKind.TABLE, re.compile(r"^\s*table\s*\d+", re.I)),
)

# Compound labels as chemists write them: "compound 7b", "(12)", "3a-3f".
_COMPOUND_LABEL = re.compile(
    r"\b(?:compound|cmpd|intermediate|analogue|analog)s?\s*"
    r"(\d+[a-z]?(?:\s*[-–]\s*\d+[a-z]?)?)\b",
    re.I,
)

# Inline SMILES are rare in papers but common in supporting data and in the
# structured submissions institutions send us.
_SMILES_HINT = re.compile(
    r"\bSMILES\s*[:=]\s*(\S+)|\bInChI=(1S?/[^\s,;]+)", re.I
)

_YIELD = re.compile(r"(\d{1,3}(?:\.\d+)?)\s*%\s*(?:yield|isolated)", re.I)


@dataclass(slots=True)
class DocumentSection:
    """One contiguous part of the manuscript."""

    kind: SectionKind
    heading: str
    text: str
    page_start: int = 0
    page_end: int = 0

    @property
    def is_route_bearing(self) -> bool:
        """True for sections that describe how the molecule was made."""
        return self.kind in {
            SectionKind.EXPERIMENTAL,
            SectionKind.SCHEME_CAPTION,
            SectionKind.SUPPORTING_INFO,
        }


@dataclass(slots=True)
class ParsedDocument:
    """A manuscript, parsed and lightly annotated.

    Attributes:
        title: Best guess at the title.
        sections: Sections in document order.
        compound_labels: Labels like "7b" that the authors use for compounds.
            These are what a structure-extraction model must resolve.
        explicit_structures: SMILES/InChI strings found literally in the text.
        reported_yields: Yield percentages, used as a feasibility signal.
        source_name: Filename or other provenance label.
    """

    title: str
    sections: list[DocumentSection] = field(default_factory=list)
    compound_labels: list[str] = field(default_factory=list)
    explicit_structures: list[str] = field(default_factory=list)
    reported_yields: list[float] = field(default_factory=list)
    source_name: str = ""

    @property
    def full_text(self) -> str:
        return "\n\n".join(s.text for s in self.sections)

    def sections_of(self, *kinds: SectionKind) -> list[DocumentSection]:
        wanted = set(kinds)
        return [s for s in self.sections if s.kind in wanted]


def _classify_heading(line: str) -> SectionKind | None:
    stripped = line.strip()
    if not stripped or len(stripped) > 120:
        return None
    for kind, pattern in _HEADING_PATTERNS:
        if pattern.match(stripped):
            return kind
    return None


def parse_text(text: str, *, source_name: str = "", title: str = "") -> ParsedDocument:
    """Split raw manuscript text into classified sections.

    Args:
        text: The manuscript as plain text or markdown.
        source_name: Provenance label stored on the result.
        title: Known title; otherwise the first substantial line is used.

    Returns:
        The parsed document.
    """
    lines = text.splitlines()
    sections: list[DocumentSection] = []
    current_kind = SectionKind.OTHER
    current_heading = ""
    buffer: list[str] = []

    def flush() -> None:
        body = "\n".join(buffer).strip()
        if body:
            sections.append(
                DocumentSection(
                    kind=current_kind, heading=current_heading, text=body
                )
            )

    for line in lines:
        # Markdown headings from pymupdf4llm come through as "## Experimental".
        probe = line.lstrip("#").strip() if line.lstrip().startswith("#") else line
        kind = _classify_heading(probe)
        if kind is not None:
            flush()
            buffer = []
            current_kind = kind
            current_heading = probe.strip()
            continue
        buffer.append(line)
    flush()

    if not title:
        for line in lines:
            candidate = line.strip().lstrip("#").strip()
            if len(candidate) > 15:
                title = candidate
                break

    labels = sorted(
        {m.group(1).strip() for m in _COMPOUND_LABEL.finditer(text)},
        key=str.lower,
    )
    structures = [
        (m.group(1) or ("InChI=" + m.group(2)))
        for m in _SMILES_HINT.finditer(text)
        if (m.group(1) or m.group(2))
    ]
    yields = sorted(
        {
            float(m.group(1))
            for m in _YIELD.finditer(text)
            if 0.0 < float(m.group(1)) <= 100.0
        }
    )

    return ParsedDocument(
        title=title or (source_name or "untitled"),
        sections=sections
        or [DocumentSection(kind=SectionKind.OTHER, heading="", text=text.strip())],
        compound_labels=labels,
        explicit_structures=structures,
        reported_yields=yields,
        source_name=source_name,
    )


def parse_pdf(path: str | Path) -> ParsedDocument:
    """Parse a PDF manuscript into sections.

    Uses pymupdf4llm so that headings, tables and reading order survive as
    markdown, which `parse_text` then classifies.

    Args:
        path: Path to the PDF.

    Returns:
        The parsed document.

    Raises:
        FileNotFoundError: If the path does not exist.
        RuntimeError: If no text could be extracted, which usually means a
            scanned document that needs OCR first.
    """
    pdf_path = Path(path)
    if not pdf_path.is_file():
        raise FileNotFoundError(pdf_path)

    import pymupdf4llm  # imported lazily: heavy, and optional for text input

    markdown = pymupdf4llm.to_markdown(str(pdf_path))
    if not markdown.strip():
        raise RuntimeError(
            f"no extractable text in {pdf_path.name}; it is probably scanned "
            "and needs OCR before ingestion"
        )
    return parse_text(markdown, source_name=pdf_path.name)
