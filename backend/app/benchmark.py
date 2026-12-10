"""Accuracy benchmark.

Build this before trusting anything else in the repo. Without a labelled set
there is no way to tell whether the pipeline works, and a novelty tool that
is confidently wrong is worse than none.

The set is small and hand-made: 10 to 20 papers from Indian groups whose
patent outcome is already known (granted, refused, or refused specifically
under Section 3(d)). Each case records what the pipeline should conclude.

Two metrics, and they are not symmetric:

* **Recall on known prior art** is the one that matters. Missing a patent
  that covers the compound is the failure that costs a researcher their
  filing. Target: 1.0, and treat anything below it as a defect.
* **False-novelty rate** is the headline number for a tech-transfer office:
  how often did we say "new" about something already claimed? This is what
  the product's trustworthiness rests on.

Precision on ranked hits is reported but deliberately not optimised. Showing
a patent agent three irrelevant patents costs minutes; missing the one
blocking patent costs the patent.
"""

from __future__ import annotations

import json
from collections.abc import Sequence
from dataclasses import asdict, dataclass, field
from datetime import date
from pathlib import Path


@dataclass(slots=True)
class BenchmarkCase:
    """One paper with a known outcome.

    Attributes:
        case_id: Short identifier.
        title: Paper title.
        doi: DOI or other locator.
        published_on: Publication date.
        smiles: The target compound, as a human has verified it. This is
            ground truth for extraction as well as for search.
        expected_compound_novel: Whether the compound was in fact new at the
            time of publication.
        blocking_prior_art: Identifiers that should be retrieved. Recall is
            measured against this list.
        expected_section_3d: Whether Section 3(d) was in fact engaged.
        outcome: What happened: 'granted', 'refused', 'refused_3d',
            'abandoned', or 'not_filed'.
        notes: Anything a human needs to know to judge a result.
    """

    case_id: str
    title: str
    doi: str
    published_on: date
    smiles: str
    expected_compound_novel: bool
    blocking_prior_art: list[str] = field(default_factory=list)
    expected_section_3d: bool = False
    outcome: str = "unknown"
    notes: str = ""


@dataclass(slots=True)
class CaseResult:
    """What the pipeline produced for one case."""

    case_id: str
    extracted_smiles: str | None
    structure_correct: bool
    predicted_compound_novel: bool | None
    retrieved_sources: list[str] = field(default_factory=list)
    predicted_section_3d: bool = False
    confidence: str = "unknown"

    def prior_art_recall(self, case: BenchmarkCase) -> float | None:
        """Share of the known blocking prior art that was retrieved.

        Returns None when the case lists no blocking prior art, so cases with
        nothing to find do not inflate the average.
        """
        if not case.blocking_prior_art:
            return None
        found = sum(
            1 for source in case.blocking_prior_art if source in self.retrieved_sources
        )
        return found / len(case.blocking_prior_art)

    def is_false_novelty(self, case: BenchmarkCase) -> bool:
        """True when we called something new that was not.

        The failure mode that destroys trust in the product.
        """
        return self.predicted_compound_novel is True and not case.expected_compound_novel

    def is_false_blocking(self, case: BenchmarkCase) -> bool:
        """True when we called something known that was in fact new.

        Costly but recoverable: a patent agent reviewing it will catch it.
        """
        return (
            self.predicted_compound_novel is False and case.expected_compound_novel
        )


@dataclass(slots=True)
class BenchmarkReport:
    """Aggregate metrics over a run.

    Attributes:
        cases_run: How many cases were evaluated.
        structure_accuracy: Share of cases where extraction got the
            structure right. Everything downstream depends on this.
        mean_prior_art_recall: Mean recall over cases that have known
            blocking prior art.
        false_novelty_count: Cases wrongly called new.
        false_blocking_count: Cases wrongly called known.
        abstentions: Cases where the pipeline declined to decide. Abstaining
            is correct behaviour under weak evidence, so this is reported
            separately rather than counted as an error.
        section_3d_accuracy: Share of cases where the 3(d) flag was right.
        per_case: Every case's verdict, for inspection.
    """

    cases_run: int
    structure_accuracy: float
    mean_prior_art_recall: float | None
    false_novelty_count: int
    false_blocking_count: int
    abstentions: int
    section_3d_accuracy: float
    per_case: list[dict[str, object]] = field(default_factory=list)

    @property
    def passes_release_bar(self) -> bool:
        """Whether these numbers are good enough to show a researcher.

        The bar is deliberately strict on the asymmetric failure: no false
        novelty calls at all, and near-complete recall of known prior art.
        """
        return (
            self.false_novelty_count == 0
            and (self.mean_prior_art_recall or 0.0) >= 0.9
            and self.structure_accuracy >= 0.9
        )

    def summary(self) -> str:
        """A short report for the terminal."""
        recall = (
            f"{self.mean_prior_art_recall:.2f}"
            if self.mean_prior_art_recall is not None
            else "n/a"
        )
        verdict = "PASS" if self.passes_release_bar else "NOT READY"
        return (
            f"cases: {self.cases_run}\n"
            f"structure accuracy: {self.structure_accuracy:.2f}\n"
            f"prior-art recall: {recall}\n"
            f"false novelty calls: {self.false_novelty_count}  "
            f"(this must be 0)\n"
            f"false blocking calls: {self.false_blocking_count}\n"
            f"abstentions: {self.abstentions}\n"
            f"section 3(d) accuracy: {self.section_3d_accuracy:.2f}\n"
            f"release bar: {verdict}"
        )


def evaluate(
    cases: Sequence[BenchmarkCase], results: Sequence[CaseResult]
) -> BenchmarkReport:
    """Score a run against the labelled set.

    Args:
        cases: The labelled cases.
        results: Pipeline output, one per case, matched by `case_id`.

    Returns:
        The aggregate report.

    Raises:
        ValueError: If a result has no matching case.
    """
    by_id = {case.case_id: case for case in cases}
    recalls: list[float] = []
    structure_hits = 0
    section_hits = 0
    false_novelty = 0
    false_blocking = 0
    abstentions = 0
    per_case: list[dict[str, object]] = []

    for result in results:
        case = by_id.get(result.case_id)
        if case is None:
            raise ValueError(f"result for unknown case {result.case_id!r}")

        recall = result.prior_art_recall(case)
        if recall is not None:
            recalls.append(recall)
        if result.structure_correct:
            structure_hits += 1
        if result.predicted_section_3d == case.expected_section_3d:
            section_hits += 1
        if result.predicted_compound_novel is None:
            abstentions += 1
        if result.is_false_novelty(case):
            false_novelty += 1
        if result.is_false_blocking(case):
            false_blocking += 1

        per_case.append(
            {
                "case_id": case.case_id,
                "title": case.title,
                "expected_novel": case.expected_compound_novel,
                "predicted_novel": result.predicted_compound_novel,
                "prior_art_recall": recall,
                "structure_correct": result.structure_correct,
                "confidence": result.confidence,
                "outcome": case.outcome,
            }
        )

    total = len(results) or 1
    return BenchmarkReport(
        cases_run=len(results),
        structure_accuracy=structure_hits / total,
        mean_prior_art_recall=(sum(recalls) / len(recalls)) if recalls else None,
        false_novelty_count=false_novelty,
        false_blocking_count=false_blocking,
        abstentions=abstentions,
        section_3d_accuracy=section_hits / total,
        per_case=per_case,
    )


def load_cases(path: str | Path) -> list[BenchmarkCase]:
    """Load labelled cases from a JSON file.

    Args:
        path: Path to a JSON array of case objects.

    Returns:
        The cases.

    Raises:
        FileNotFoundError: If the file is missing.
        ValueError: If a record is malformed.
    """
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    cases: list[BenchmarkCase] = []
    for raw in data:
        try:
            cases.append(
                BenchmarkCase(
                    case_id=raw["case_id"],
                    title=raw["title"],
                    doi=raw["doi"],
                    published_on=date.fromisoformat(raw["published_on"]),
                    smiles=raw["smiles"],
                    expected_compound_novel=bool(raw["expected_compound_novel"]),
                    blocking_prior_art=list(raw.get("blocking_prior_art", [])),
                    expected_section_3d=bool(raw.get("expected_section_3d", False)),
                    outcome=raw.get("outcome", "unknown"),
                    notes=raw.get("notes", ""),
                )
            )
        except (KeyError, TypeError, ValueError) as exc:
            raise ValueError(f"malformed benchmark case: {raw!r}") from exc
    return cases


def save_report(report: BenchmarkReport, path: str | Path) -> None:
    """Write a report to JSON so runs can be compared over time."""
    Path(path).write_text(
        json.dumps(asdict(report), indent=2, default=str), encoding="utf-8"
    )
