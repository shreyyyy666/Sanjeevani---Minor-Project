"""Tests for offline molecule detection in manuscript text."""

from __future__ import annotations

from app.chem.detect import DetectionSource, detect_molecules

TEXT = """## Results

We prepared 4-chloroquinazoline (3a) and coupled it with 3-ethynylaniline
to give the target 7b. The starting material was quinazolin-4(3H)-one.
Compound 7b was tested against EGFR.
"""


def by_name(result, name):
    return next(m for m in result.molecules if m.name.lower() == name.lower())


def test_finds_named_compounds_by_structure():
    result = detect_molecules(TEXT)
    names = {m.name.lower() for m in result.molecules}
    assert {"4-chloroquinazoline", "quinazolin-4(3h)-one", "3-ethynylaniline"} <= names
    chloro = by_name(result, "4-chloroquinazoline")
    assert chloro.smiles
    assert chloro.inchikey
    assert chloro.source is DetectionSource.NAME


def test_links_a_name_to_the_paper_label():
    assert by_name(detect_molecules(TEXT), "4-chloroquinazoline").label == "3a"


def test_every_detection_points_at_its_place_in_the_text():
    result = detect_molecules(TEXT)
    for m in result.molecules:
        assert m.evidence
        assert TEXT[m.start : m.end].lower() == m.name.lower()


def test_labels_without_a_structure_are_reported_for_the_researcher():
    result = detect_molecules(TEXT)
    # 7b is the product; its structure is only drawn in a figure.
    assert "7b" in result.unresolved_labels
    assert "3a" not in result.unresolved_labels


def test_explicit_smiles_are_detected():
    result = detect_molecules("The target was confirmed. SMILES: C#Cc1cccc(Nc2ncnc3ccccc23)c1")
    hits = [m for m in result.molecules if m.source is DetectionSource.SMILES]
    assert len(hits) == 1


def test_duplicates_are_merged_by_identity():
    text = "Ethanol was used. The ethanol was then removed. Then ethanol again."
    result = detect_molecules(text)
    assert [m.name.lower() for m in result.molecules].count("ethanol") == 1
    assert by_name(result, "ethanol").mentions == 3


def test_ordinary_words_are_not_molecules():
    result = detect_molecules("The white solid was collected and dried under nitrogen, then stored in water.")
    # Single atoms and trivial species (nitrogen, water) are not reported.
    assert result.molecules == []


def test_empty_text():
    result = detect_molecules("")
    assert result.molecules == [] and result.unresolved_labels == []
