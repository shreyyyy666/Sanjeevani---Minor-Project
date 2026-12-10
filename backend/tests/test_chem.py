"""Tests for structure normalisation, similarity and Section 3(d).

These use real drug structures, because the failure modes that matter are
chemical, not syntactic: a salt that should be stripped, a stereoisomer that
should still match, a scaffold that should group a series.
"""

from __future__ import annotations

import pytest

from app.chem.section3d import FormChange, assess
from app.chem.similarity import MatchKind, classify_match, tanimoto
from app.chem.structures import StructureError, normalise, try_normalise

ASPIRIN = "CC(=O)Oc1ccccc1C(=O)O"
IBUPROFEN = "CC(C)Cc1ccc(cc1)C(C)C(=O)O"
NAPROXEN = "COc1ccc2cc(ccc2c1)C(C)C(=O)O"
# Same parent as ibuprofen, supplied as a sodium salt.
IBUPROFEN_SODIUM = "CC(C)Cc1ccc(cc1)C(C)C(=O)[O-].[Na+]"
# Imatinib mesylate: the Novartis v. Union of India compound, a salt form.
IMATINIB = (
    "Cc1ccc(cc1Nc1nccc(n1)-c1cccnc1)NC(=O)c1ccc(cc1)CN1CCN(C)CC1"
)
IMATINIB_MESYLATE = IMATINIB + ".CS(=O)(=O)O"


class TestNormalise:
    def test_canonical_keys_are_stable(self) -> None:
        a = normalise(ASPIRIN)
        b = normalise("OC(=O)c1ccccc1OC(C)=O")  # same molecule, written differently
        assert a.inchikey == b.inchikey
        assert a.smiles == b.smiles

    def test_salt_is_stripped_to_parent(self) -> None:
        salt = normalise(IBUPROFEN_SODIUM)
        parent = normalise(IBUPROFEN)
        assert salt.had_salt
        assert "[Na+]" in salt.stripped_fragments
        # The parent acid is what prior-art search must key on.
        assert salt.skeleton_key == parent.skeleton_key

    def test_mesylate_counter_ion_recorded(self) -> None:
        result = normalise(IMATINIB_MESYLATE)
        assert result.had_salt
        assert any("S" in frag for frag in result.stripped_fragments)

    def test_scaffold_groups_a_series(self) -> None:
        # Both are arylpropionic acids but on different ring systems, so
        # their Murcko scaffolds should differ.
        assert normalise(IBUPROFEN).murcko_scaffold != normalise(
            NAPROXEN
        ).murcko_scaffold

    def test_rejects_garbage(self) -> None:
        with pytest.raises(StructureError):
            normalise("not a molecule at all")

    def test_try_normalise_returns_none(self) -> None:
        assert try_normalise("@@@@") is None

    def test_formula_and_weight(self) -> None:
        aspirin = normalise(ASPIRIN)
        assert aspirin.formula == "C9H8O4"
        assert 180.0 < aspirin.molecular_weight < 180.3


class TestSimilarity:
    def test_identical_is_one(self) -> None:
        assert tanimoto(ASPIRIN, ASPIRIN) == pytest.approx(1.0)

    def test_unrelated_is_low(self) -> None:
        assert tanimoto(ASPIRIN, IMATINIB) < 0.3

    def test_exact_match_classified_first(self) -> None:
        query = normalise(IBUPROFEN)
        kind, score = classify_match(query, normalise(IBUPROFEN))
        assert kind is MatchKind.EXACT
        assert score == pytest.approx(1.0)

    def test_salt_form_matches_parent_skeleton(self) -> None:
        # After normalisation a salt and its parent are the same compound,
        # which is the behaviour prior-art search depends on.
        kind, _ = classify_match(
            normalise(IBUPROFEN), normalise(IBUPROFEN_SODIUM)
        )
        assert kind is MatchKind.EXACT

    def test_distinct_drugs_are_unrelated(self) -> None:
        kind, _ = classify_match(normalise(ASPIRIN), normalise(IMATINIB))
        assert kind is MatchKind.UNRELATED


class TestSection3d:
    def test_salt_of_known_drug_flags(self) -> None:
        result = assess(
            normalise(IMATINIB_MESYLATE),
            document_text="We report the mesylate salt form of the known kinase inhibitor.",
            strongest_prior_match=MatchKind.EXACT,
            prior_match_reference="US5521184",
        )
        assert result.applies
        assert FormChange.SALT in result.form_changes
        assert result.known_substance_reference == "US5521184"

    def test_polymorph_language_detected(self) -> None:
        result = assess(
            normalise(ASPIRIN),
            document_text=(
                "Crystalline Form II was characterised by powder X-ray "
                "diffraction and showed improved solubility and better "
                "shelf life."
            ),
        )
        assert result.applies
        assert FormChange.POLYMORPH in result.form_changes
        # Solubility and shelf life are exactly what Novartis held
        # insufficient, so the report must flag the missing efficacy data.
        assert result.needs_efficacy_evidence
        assert "solubility" in result.insufficient_properties

    def test_therapeutic_efficacy_satisfies_the_test(self) -> None:
        result = assess(
            normalise(ASPIRIN),
            document_text=(
                "The new polymorph showed improved efficacy in vivo, with "
                "tumour regression at 20 mg/kg and an IC50 of 4 nM."
            ),
        )
        assert result.applies
        assert result.efficacy_data_present
        assert not result.needs_efficacy_evidence

    def test_new_chemical_entity_does_not_flag(self) -> None:
        result = assess(
            normalise(IBUPROFEN),
            document_text="We report a new scaffold with no known precedent.",
            strongest_prior_match=MatchKind.UNRELATED,
        )
        assert not result.applies
