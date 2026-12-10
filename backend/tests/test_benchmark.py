"""Tests for the benchmark scorer.

The asymmetry is the point: a false novelty call must fail the release bar on
its own, while abstaining must not be punished.
"""

from __future__ import annotations

import json
from datetime import date

import pytest

from app.benchmark import BenchmarkCase, CaseResult, evaluate, load_cases

CASE = BenchmarkCase(
    case_id="c1",
    title="A quinazoline paper",
    doi="10.1021/example",
    published_on=date(2019, 5, 1),
    smiles="CC(C)Cc1ccc(cc1)C(C)C(=O)O",
    expected_compound_novel=False,
    blocking_prior_art=["US5521184", "EP0564409"],
    expected_section_3d=True,
    outcome="refused_3d",
)


def test_recall_counts_only_known_blocking_art() -> None:
    result = CaseResult(
        case_id="c1",
        extracted_smiles=CASE.smiles,
        structure_correct=True,
        predicted_compound_novel=False,
        retrieved_sources=["US5521184", "US9999999"],
    )
    assert result.prior_art_recall(CASE) == 0.5


def test_recall_is_none_when_nothing_to_find() -> None:
    case = BenchmarkCase(
        case_id="c2",
        title="Genuinely new compound",
        doi="10.1021/new",
        published_on=date(2024, 1, 1),
        smiles="CCO",
        expected_compound_novel=True,
    )
    result = CaseResult(
        case_id="c2",
        extracted_smiles="CCO",
        structure_correct=True,
        predicted_compound_novel=True,
    )
    # Cases with no blocking art must not inflate the recall average.
    assert result.prior_art_recall(case) is None


def test_false_novelty_detected() -> None:
    result = CaseResult(
        case_id="c1",
        extracted_smiles=CASE.smiles,
        structure_correct=True,
        predicted_compound_novel=True,  # wrong: prior art exists
    )
    assert result.is_false_novelty(CASE)
    assert not result.is_false_blocking(CASE)


def test_abstention_is_not_an_error() -> None:
    result = CaseResult(
        case_id="c1",
        extracted_smiles=CASE.smiles,
        structure_correct=True,
        predicted_compound_novel=None,
        confidence="cannot_tell",
    )
    assert not result.is_false_novelty(CASE)
    assert not result.is_false_blocking(CASE)


def test_single_false_novelty_fails_the_release_bar() -> None:
    report = evaluate(
        [CASE],
        [
            CaseResult(
                case_id="c1",
                extracted_smiles=CASE.smiles,
                structure_correct=True,
                predicted_compound_novel=True,
                retrieved_sources=CASE.blocking_prior_art,
                predicted_section_3d=True,
            )
        ],
    )
    assert report.false_novelty_count == 1
    # Perfect recall does not redeem a false novelty call.
    assert report.mean_prior_art_recall == 1.0
    assert not report.passes_release_bar


def test_clean_run_passes() -> None:
    report = evaluate(
        [CASE],
        [
            CaseResult(
                case_id="c1",
                extracted_smiles=CASE.smiles,
                structure_correct=True,
                predicted_compound_novel=False,
                retrieved_sources=CASE.blocking_prior_art,
                predicted_section_3d=True,
            )
        ],
    )
    assert report.passes_release_bar
    assert report.section_3d_accuracy == 1.0
    assert "PASS" in report.summary()


def test_poor_recall_fails_even_with_right_verdict() -> None:
    report = evaluate(
        [CASE],
        [
            CaseResult(
                case_id="c1",
                extracted_smiles=CASE.smiles,
                structure_correct=True,
                predicted_compound_novel=False,
                retrieved_sources=[],  # found nothing
                predicted_section_3d=True,
            )
        ],
    )
    # A right answer reached without evidence is not a pass: a patent agent
    # has nothing to check.
    assert not report.passes_release_bar


def test_unknown_case_is_rejected() -> None:
    result = CaseResult(
        case_id="nope",
        extracted_smiles=None,
        structure_correct=False,
        predicted_compound_novel=None,
    )
    with pytest.raises(ValueError, match="unknown case"):
        evaluate([CASE], [result])


def test_load_cases_round_trip(tmp_path) -> None:
    path = tmp_path / "cases.json"
    path.write_text(
        json.dumps(
            [
                {
                    "case_id": "c1",
                    "title": "t",
                    "doi": "d",
                    "published_on": "2019-05-01",
                    "smiles": "CCO",
                    "expected_compound_novel": False,
                    "blocking_prior_art": ["US1"],
                    "expected_section_3d": True,
                    "outcome": "refused_3d",
                }
            ]
        ),
        encoding="utf-8",
    )
    cases = load_cases(path)
    assert len(cases) == 1
    assert cases[0].published_on == date(2019, 5, 1)


def test_malformed_case_is_rejected(tmp_path) -> None:
    path = tmp_path / "bad.json"
    path.write_text(json.dumps([{"case_id": "c1"}]), encoding="utf-8")
    with pytest.raises(ValueError, match="malformed benchmark case"):
        load_cases(path)
