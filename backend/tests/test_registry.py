"""Tests for the institutional registry.

The property being tested is confidentiality, not functionality: the server
must be unable to learn a structure, and an overlap check must reveal only a
count.
"""

from __future__ import annotations

from datetime import datetime, timezone

from app.chem.structures import normalise
from app.registry.commitments import (
    MatchScope,
    blind_tokens,
    check_overlap,
    make_commitment,
    new_round_salt,
    priority_evidence,
    verify_commitment,
)

DRUG_A = "CC(C)Cc1ccc(cc1)C(C)C(=O)O"  # ibuprofen
DRUG_B = "COc1ccc2cc(ccc2c1)C(C)C(=O)O"  # naproxen
DRUG_C = "CC(=O)Oc1ccccc1C(=O)O"  # aspirin


class TestCommitments:
    def test_commitment_verifies_with_the_right_nonce(self) -> None:
        structure = normalise(DRUG_A)
        commitment = make_commitment(structure, institution_id="iit-bombay")
        assert commitment.nonce is not None
        assert verify_commitment(commitment, structure, commitment.nonce)

    def test_commitment_fails_with_a_different_structure(self) -> None:
        commitment = make_commitment(
            normalise(DRUG_A), institution_id="iit-bombay"
        )
        assert commitment.nonce is not None
        assert not verify_commitment(commitment, normalise(DRUG_B), commitment.nonce)

    def test_commitment_fails_with_a_wrong_nonce(self) -> None:
        structure = normalise(DRUG_A)
        commitment = make_commitment(structure, institution_id="iit-bombay")
        assert not verify_commitment(commitment, structure, "0" * 32)

    def test_digest_differs_for_the_same_structure_each_time(self) -> None:
        # Fresh nonce per commitment: two institutions committing to the same
        # compound must not produce the same digest, or the server could
        # detect the overlap without consent.
        structure = normalise(DRUG_A)
        first = make_commitment(structure, institution_id="a")
        second = make_commitment(structure, institution_id="b")
        assert first.digest != second.digest

    def test_redacted_drops_the_nonce(self) -> None:
        commitment = make_commitment(normalise(DRUG_A), institution_id="a")
        stored = commitment.redacted()
        assert stored.nonce is None
        assert stored.digest == commitment.digest

    def test_priority_evidence_does_not_overclaim(self) -> None:
        commitment = make_commitment(
            normalise(DRUG_A),
            institution_id="iit-bombay",
            created_at=datetime(2026, 3, 1, tzinfo=timezone.utc),
        )
        text = priority_evidence(commitment)
        assert "2026-03-01" in text
        # It must not be mistaken for a filing.
        assert "not a patent filing" in text
        assert "does not establish a priority date" in text


class TestOverlap:
    def test_shared_compound_is_detected(self) -> None:
        salt = new_round_salt()
        ours = blind_tokens([normalise(DRUG_A), normalise(DRUG_C)], round_salt=salt)
        theirs = blind_tokens([normalise(DRUG_A), normalise(DRUG_B)], round_salt=salt)

        result = check_overlap(
            ours, theirs, scope=MatchScope.SKELETON, institutions=("a", "b")
        )
        assert result.has_overlap
        assert result.overlap_count == 1

    def test_no_shared_compound_reveals_nothing(self) -> None:
        salt = new_round_salt()
        ours = blind_tokens([normalise(DRUG_C)], round_salt=salt)
        theirs = blind_tokens([normalise(DRUG_B)], round_salt=salt)

        result = check_overlap(
            ours, theirs, scope=MatchScope.SKELETON, institutions=("a", "b")
        )
        assert not result.has_overlap
        assert result.overlap_count == 0
        assert "no record of this check is kept" in result.guidance.lower()

    def test_tokens_are_not_reversible_to_structures(self) -> None:
        salt = new_round_salt()
        tokens = blind_tokens([normalise(DRUG_A)], round_salt=salt)
        # No part of the structure survives in the token.
        assert DRUG_A not in tokens[0]
        assert normalise(DRUG_A).inchikey not in tokens[0]

    def test_tokens_differ_between_rounds(self) -> None:
        structures = [normalise(DRUG_A)]
        first = blind_tokens(structures, round_salt=new_round_salt())
        second = blind_tokens(structures, round_salt=new_round_salt())
        # Per-round salt stops tokens accumulating into a dictionary.
        assert first != second

    def test_guidance_avoids_starting_a_publication_race(self) -> None:
        salt = new_round_salt()
        tokens = blind_tokens([normalise(DRUG_A)], round_salt=salt)
        result = check_overlap(
            tokens, tokens, scope=MatchScope.SKELETON, institutions=("a", "b")
        )
        guidance = result.guidance.lower()
        assert "neither is told which compound" in guidance
        assert "race to publish" in guidance

    def test_similarity_scope_is_refused(self) -> None:
        # Matching on fingerprints would leak structural information, so the
        # scope must not silently work.
        tokens = blind_tokens(
            [normalise(DRUG_A)],
            round_salt=new_round_salt(),
            scope=MatchScope.SIMILARITY,
        )
        assert tokens == []
