"""Tests for the per-molecule profile shown in the workspace."""

from __future__ import annotations

import pytest

from app.chem.profile import profile_molecule
from app.chem.structures import StructureError

ERLOTINIB_CORE = "C#Cc1cccc(Nc2ncnc3ccccc23)c1"
ASPIRIN = "CC(=O)Oc1ccccc1C(=O)O"


def test_identity_matches_normalisation():
    p = profile_molecule(ASPIRIN)
    assert p.formula == "C9H8O4"
    assert p.inchikey == "BSYNRYMUTXBXSQ-UHFFFAOYSA-N"
    assert p.smiles


def test_drug_likeness_descriptors_are_sane():
    p = profile_molecule(ASPIRIN)
    assert 180 < p.molecular_weight < 181
    assert p.hbd == 1
    assert p.hba >= 3
    assert 60 < p.tpsa < 70
    assert p.lipinski_violations == 0
    assert 0 < p.qed <= 1


def test_synthetic_accessibility_is_on_its_1_to_10_scale():
    easy = profile_molecule(ASPIRIN).sa_score
    assert 1 <= easy <= 10
    assert easy < 3  # aspirin is trivial to make


def test_ring_counts():
    p = profile_molecule(ERLOTINIB_CORE)
    assert p.rings == 3
    assert p.aromatic_rings == 3


def test_depiction_is_a_safe_inline_svg():
    svg = profile_molecule(ASPIRIN).svg
    assert svg.lstrip().startswith("<svg")
    assert "<script" not in svg.lower()
    assert "onload" not in svg.lower()
    # No fixed background: the page's surface shows through in light and dark mode.
    assert "fill:#FFFFFF" not in svg


def test_salt_form_is_reported():
    p = profile_molecule("CC(C)Cc1ccc(cc1)C(C)C(=O)[O-].[Na+]")
    assert p.had_salt
    assert "[Na+]" in p.stripped_fragments


def test_rejects_garbage():
    with pytest.raises(StructureError):
        profile_molecule("not a molecule")
