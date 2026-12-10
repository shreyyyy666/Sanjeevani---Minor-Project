"""Chemistry-aware semantic chunking.

Fixed-size chunking is actively harmful here. A single experimental
procedure -- "to a stirred solution of 3a (1.2 g) in DMF at 0 degrees C was
added..." -- is one indivisible unit of prior art. Cut it in half and both
halves become useless for deciding route novelty.

So chunking works in two stages:

1. Hard boundaries that chemistry imposes: section edges, and the start of
   each numbered compound's procedure. These are never crossed.
2. Semantic splitting inside those boundaries: adjacent sentences are
   embedded, and a new chunk starts where meaning shifts most sharply
   (the percentile-threshold method), so a chunk stays on one topic.

Sentence splitting is deliberately conservative about chemical text, where
periods appear inside "m.p.", "Et.OAc", "1.2 g" and "J = 8.4 Hz".
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass, field

import numpy as np

from app.config import get_settings
from app.ingest.documents import DocumentSection, ParsedDocument, SectionKind

# Sentinels used while masking periods that must not end a sentence. They are
# control characters, so they cannot occur in real manuscript text.
_SENTINEL = "\x00"
_DECIMAL = "\x01"

# Abbreviations whose trailing period must not end a sentence.
_PROTECTED_ABBREVIATIONS: tuple[str, ...] = (
    "m.p",
    "b.p",
    "r.t",
    "eq",
    "equiv",
    "cf",
    "ca",
    "approx",
    "vs",
    "et al",
    "e.g",
    "i.e",
    "Fig",
    "Ref",
    "No",
    "wt",
    "vol",
    "min",
    "h",
    "aq",
    "sat",
    "anhyd",
    "conc",
    "dec",
)

# A procedure opens with a compound label heading, in one of two styles that
# journals use interchangeably:
#   "7b. A solution of 3a (0.50 g) ..."              -- bare label
#   "4-chloroquinazoline (3a). To a stirred ..."     -- name then label
_PROCEDURE_START_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"^\s*(?:(?:general\s+)?(?:procedure|synthesis|preparation)\s+"
        r"(?:for|of)\s+|compound\s+)?"
        r"(\d+[a-z]?)\s*[.:)–-]\s+\S",
        re.I,
    ),
    # The label must be followed by a terminator, so "EtOAc (3 x 50 mL)"
    # inside a procedure body does not start a new block.
    re.compile(r"^\s*\S[^\n]{0,140}?\(\s*(\d+[a-z]?)\s*\)\s*[.:]\s+\S"),
)

# Sentence end: terminator, optional quote/bracket, whitespace, then a capital
# letter, digit or opening bracket.
_SENTENCE_END = re.compile(r"(?<=[.!?])[\"')\]]?\s+(?=[A-Z(\[\d])")


@dataclass(slots=True)
class Chunk:
    """One retrievable unit of text.

    Attributes:
        text: The chunk's content.
        section_kind: Which section it came from, used to filter retrieval.
        heading: The section heading it sits under.
        ordinal: Position within the document.
        compound_labels: Compound labels mentioned, so a chunk can be pulled
            up by "what did they do to make 7b?".
        is_procedure: True when this chunk is a synthesis procedure. These
            are the chunks that decide route novelty.
        token_estimate: Rough token count.
    """

    text: str
    section_kind: SectionKind
    heading: str = ""
    ordinal: int = 0
    compound_labels: list[str] = field(default_factory=list)
    is_procedure: bool = False
    token_estimate: int = 0

    def metadata(self) -> dict[str, object]:
        """Payload stored alongside the vector in Qdrant."""
        return {
            "section_kind": self.section_kind.value,
            "heading": self.heading,
            "ordinal": self.ordinal,
            "compound_labels": self.compound_labels,
            "is_procedure": self.is_procedure,
        }


def estimate_tokens(text: str) -> int:
    """Approximate token count without loading a tokeniser.

    Chemical text tokenises badly -- formulae and reagent names fragment --
    so this uses a conservative ratio rather than a word count.
    """
    return max(1, int(len(text) / 3.6))


def split_sentences(text: str) -> list[str]:
    """Split chemical prose into sentences.

    Args:
        text: The text to split.

    Returns:
        Sentences, with chemical abbreviations and decimals kept intact.
    """
    if not text.strip():
        return []

    # Mask protected periods so the splitter cannot break on them.
    masked = text
    for i, abbr in enumerate(_PROTECTED_ABBREVIATIONS):
        replacement = f"{abbr}{_SENTINEL}{i}{_SENTINEL}"
        masked = re.sub(
            rf"\b{re.escape(abbr)}\.",
            lambda _m, r=replacement: r,
            masked,
            flags=re.I,
        )
    # Decimals: 1.2 g, J = 8.4 Hz.
    masked = re.sub(r"(\d)\.(\d)", lambda m: f"{m.group(1)}{_DECIMAL}{m.group(2)}", masked)

    pieces = [p.strip() for p in _SENTENCE_END.split(masked) if p.strip()]

    restored: list[str] = []
    for piece in pieces:
        out = piece.replace(_DECIMAL, ".")
        for i, abbr in enumerate(_PROTECTED_ABBREVIATIONS):
            out = out.replace(f"{abbr}{_SENTINEL}{i}{_SENTINEL}", f"{abbr}.")
        restored.append(out)
    return restored


def _procedure_label(line: str) -> str | None:
    stripped = line.strip()
    for pattern in _PROCEDURE_START_PATTERNS:
        match = pattern.match(stripped)
        if match:
            return match.group(1)
    return None


def split_procedures(section: DocumentSection) -> list[tuple[str, list[str]]]:
    """Split an experimental section into one block per compound.

    Args:
        section: An experimental or supporting-information section.

    Returns:
        A list of (text, compound_labels) blocks. Each block is a complete
        procedure and must not be split further by the semantic stage.
    """
    blocks: list[tuple[str, list[str]]] = []
    current: list[str] = []
    labels: list[str] = []

    for line in section.text.splitlines():
        label = _procedure_label(line)
        if label and current:
            blocks.append(("\n".join(current).strip(), labels))
            current, labels = [], []
        if label:
            labels.append(label)
        current.append(line)

    if current:
        blocks.append(("\n".join(current).strip(), labels))
    return [(text, labs) for text, labs in blocks if text]


def _breakpoints(
    embeddings: np.ndarray, *, percentile: float
) -> list[int]:
    """Indices where a new chunk should start, by semantic distance.

    Cosine distance between each adjacent sentence pair is computed; a
    breakpoint goes wherever the distance exceeds the given percentile. Using
    a percentile rather than a fixed threshold keeps behaviour stable across
    writing styles.
    """
    if len(embeddings) < 2:
        return []

    norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    unit = embeddings / norms
    similarities = np.sum(unit[:-1] * unit[1:], axis=1)
    distances = 1.0 - similarities

    if distances.size == 0:
        return []
    cutoff = float(np.percentile(distances, percentile))
    return [i + 1 for i, d in enumerate(distances) if float(d) > cutoff]


def chunk_text(
    text: str,
    *,
    embeddings: np.ndarray | None = None,
    section_kind: SectionKind = SectionKind.OTHER,
    heading: str = "",
    keep_whole: bool = False,
) -> list[str]:
    """Split one passage into semantically coherent pieces.

    Args:
        text: The passage.
        embeddings: Sentence embeddings aligned with `split_sentences(text)`.
            When None, splitting falls back to size-based packing.
        section_kind: Used only for defaults.
        heading: Unused here; carried by the caller.
        keep_whole: When True the passage is never split unless it exceeds
            the hard maximum. Set for synthesis procedures.

    Returns:
        The chunk texts.
    """
    settings = get_settings()
    sentences = split_sentences(text)
    if not sentences:
        return []

    if keep_whole and estimate_tokens(text) <= settings.chunk_max_tokens:
        return [text.strip()]

    if embeddings is not None and len(embeddings) == len(sentences):
        starts = set(
            _breakpoints(
                embeddings, percentile=settings.semantic_breakpoint_percentile
            )
        )
    else:
        starts = set()

    chunks: list[str] = []
    current: list[str] = []
    current_tokens = 0

    for i, sentence in enumerate(sentences):
        tokens = estimate_tokens(sentence)
        semantic_break = i in starts and current_tokens >= settings.chunk_target_tokens
        size_break = current_tokens + tokens > settings.chunk_max_tokens

        if current and (semantic_break or size_break):
            chunks.append(" ".join(current).strip())
            overlap = (
                current[-settings.chunk_overlap_sentences :]
                if settings.chunk_overlap_sentences
                else []
            )
            current = list(overlap)
            current_tokens = sum(estimate_tokens(s) for s in current)

        current.append(sentence)
        current_tokens += tokens

    if current:
        chunks.append(" ".join(current).strip())
    return [c for c in chunks if c]


async def chunk_document(
    document: ParsedDocument,
    embed_sentences: object | None = None,
) -> list[Chunk]:
    """Chunk a whole manuscript.

    Args:
        document: The parsed manuscript.
        embed_sentences: Optional async callable taking a sequence of strings
            and returning an (n, dim) array, used for semantic splitting.
            When omitted, chunking is structural and size-based only, which
            is a reasonable fallback and needs no model.

    Returns:
        All chunks, in document order.
    """
    chunks: list[Chunk] = []
    ordinal = 0

    for section in document.sections:
        # References add noise and no prior-art value of their own.
        if section.kind is SectionKind.REFERENCES:
            continue

        if section.kind in {SectionKind.EXPERIMENTAL, SectionKind.SUPPORTING_INFO}:
            blocks = split_procedures(section)
            for text, labels in blocks:
                pieces = chunk_text(
                    text, section_kind=section.kind, keep_whole=True
                )
                for piece in pieces:
                    chunks.append(
                        Chunk(
                            text=piece,
                            section_kind=section.kind,
                            heading=section.heading,
                            ordinal=ordinal,
                            compound_labels=labels,
                            is_procedure=bool(labels),
                            token_estimate=estimate_tokens(piece),
                        )
                    )
                    ordinal += 1
            continue

        sentences = split_sentences(section.text)
        embeddings: np.ndarray | None = None
        if embed_sentences is not None and len(sentences) > 2:
            embeddings = await embed_sentences(sentences)  # type: ignore[operator]

        for piece in chunk_text(
            section.text,
            embeddings=embeddings,
            section_kind=section.kind,
            heading=section.heading,
        ):
            chunks.append(
                Chunk(
                    text=piece,
                    section_kind=section.kind,
                    heading=section.heading,
                    ordinal=ordinal,
                    token_estimate=estimate_tokens(piece),
                )
            )
            ordinal += 1

    return chunks


def procedure_chunks(chunks: Sequence[Chunk]) -> list[Chunk]:
    """Return only the synthesis-procedure chunks."""
    return [c for c in chunks if c.is_procedure]
