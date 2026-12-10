"""Institutional registry: hash commitments and blind overlap checks.

The institutional network only works if it reveals nothing. No institution
will upload unpublished structures to a third party, and a design that asks
them to is dead on arrival.

So the server never sees a structure. It sees salted hashes:

* Commitment -- a hash of the structure plus a nonce, timestamped. The
  institution keeps the nonce. Later they can prove they held that exact
  structure on that date by revealing it; until then the server cannot work
  out what it was.
* Overlap check -- both sides hash their identity keys with a shared
  per-round salt and compare hashes. A match means two institutions hold the
  same compound. Neither learns anything about the non-matching entries.

One deliberate design decision: on a match, *neither side is told what
matched*. Telling two labs "someone else is working on this" starts a race
to publish, which is exactly what this product exists to prevent. Both
tech-transfer offices are notified that an overlap exists and offered a
brokered disclosure that needs consent from both.

Similarity matching (rather than exact) is not implemented, and should not
be faked: fingerprints leak structural information, so matching on them
without real private set intersection or homomorphic encryption would break
the confidentiality promise. The `MatchScope` enum marks it as unsupported.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from enum import StrEnum

from app.chem.structures import NormalisedStructure
from app.config import get_settings

_HASH = "sha256"
_ITERATIONS = 600_000  # OWASP 2023 floor for PBKDF2-SHA256 (security review L5)

# A round with more tokens than any real institution holds is a dictionary
# attack, not a comparison (security review M4).
MAX_TOKENS_PER_ROUND = 50_000


class MatchScope(StrEnum):
    """What the registry can compare."""

    EXACT_COMPOUND = "exact_compound"  # full InChIKey
    SKELETON = "skeleton"  # stereo/tautomer-insensitive
    SCAFFOLD = "scaffold"  # same series
    SIMILARITY = "similarity"  # NOT SUPPORTED: would leak structure


class CommitmentError(ValueError):
    """Raised on malformed or unverifiable commitments."""


class RegistryError(ValueError):
    """Raised when an overlap check is malformed or abusive."""


@dataclass(frozen=True, slots=True)
class Commitment:
    """Timestamped proof that an institution held a structure.

    Attributes:
        digest: Hex hash of (structure key + nonce).
        scope: Which identity key was committed.
        created_at: When the commitment was recorded.
        institution_id: Who made it.
        nonce: The random value. Returned to the institution once, then
            discarded server-side; without it the digest cannot be reversed
            and cannot be proven either.
    """

    digest: str
    scope: MatchScope
    created_at: datetime
    institution_id: str
    nonce: str | None = None

    def redacted(self) -> Commitment:
        """A copy safe to store server-side, with the nonce removed."""
        return Commitment(
            digest=self.digest,
            scope=self.scope,
            created_at=self.created_at,
            institution_id=self.institution_id,
            nonce=None,
        )


def _structure_key(structure: NormalisedStructure, scope: MatchScope) -> str:
    if scope is MatchScope.EXACT_COMPOUND:
        return structure.inchikey
    if scope is MatchScope.SKELETON:
        return structure.skeleton_key
    if scope is MatchScope.SCAFFOLD:
        if not structure.murcko_scaffold:
            raise CommitmentError(
                "compound has no Murcko scaffold (acyclic); use SKELETON scope"
            )
        return structure.murcko_scaffold
    raise CommitmentError(
        f"scope {scope.value!r} is not supported: matching on fingerprint "
        "similarity would leak structural information about unpublished work"
    )


def _derive(key_material: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac(
        _HASH, key_material.encode("utf-8"), salt.encode("utf-8"), _ITERATIONS
    ).hex()


def make_commitment(
    structure: NormalisedStructure,
    *,
    institution_id: str,
    scope: MatchScope = MatchScope.EXACT_COMPOUND,
    created_at: datetime | None = None,
) -> Commitment:
    """Create a timestamped commitment to a structure.

    The institution stores the returned nonce. The server stores only
    `redacted()`. This gives a researcher evidence of when they held a
    structure, which is useful even before anything is filed.

    Args:
        structure: The normalised structure to commit to.
        institution_id: The committing institution.
        scope: Which identity key to commit.
        created_at: Timestamp override, for tests.

    Returns:
        The commitment, including the nonce.

    Raises:
        CommitmentError: If the scope cannot be used for this structure.
    """
    nonce = secrets.token_hex(16)
    key = _structure_key(structure, scope)
    digest = _derive(f"{key}|{nonce}", get_settings().registry_salt)
    return Commitment(
        digest=digest,
        scope=scope,
        created_at=created_at or datetime.now(timezone.utc),
        institution_id=institution_id,
        nonce=nonce,
    )


def verify_commitment(
    commitment: Commitment, structure: NormalisedStructure, nonce: str
) -> bool:
    """Check that a revealed structure and nonce produce the commitment.

    Args:
        commitment: The stored commitment.
        structure: The structure now being revealed.
        nonce: The nonce the institution kept.

    Returns:
        True when the commitment matches.
    """
    try:
        key = _structure_key(structure, commitment.scope)
    except CommitmentError:
        return False
    expected = _derive(f"{key}|{nonce}", get_settings().registry_salt)
    return hmac.compare_digest(expected, commitment.digest)


def blind_tokens(
    structures: Iterable[NormalisedStructure],
    *,
    round_salt: str,
    scope: MatchScope = MatchScope.SKELETON,
) -> list[str]:
    """Hash structures into comparable tokens for one matching round.

    Run by each institution locally. A fresh `round_salt` per round means
    tokens cannot be accumulated across rounds into a usable dictionary.

    Args:
        structures: The institution's normalised structures.
        round_salt: Salt agreed for this round only.
        scope: Which identity key to compare on.

    Returns:
        Hex tokens, order shuffled so position reveals nothing.
    """
    tokens: list[str] = []
    for structure in structures:
        try:
            tokens.append(_derive(_structure_key(structure, scope), round_salt))
        except CommitmentError:
            continue  # skip compounds the scope cannot describe
    secrets.SystemRandom().shuffle(tokens)
    return tokens


@dataclass(slots=True)
class OverlapResult:
    """What a party learns from an overlap check: a count, nothing more.

    The matching tokens are deliberately absent. Each party computed its own
    tokens, so handing back the matches would tell it exactly which of its
    compounds the other side holds (security review M4). Only the broker
    sees them, through `broker_matches`, after both sides consent.

    Attributes:
        overlap_count: How many entries matched.
        scope: What was compared.
        institutions: The two institutions involved.
        guidance: What happens next.
    """

    overlap_count: int
    scope: MatchScope
    institutions: tuple[str, str]
    guidance: str = ""

    @property
    def has_overlap(self) -> bool:
        return self.overlap_count > 0


def check_overlap(
    our_tokens: Sequence[str],
    their_tokens: Sequence[str],
    *,
    scope: MatchScope,
    institutions: tuple[str, str],
) -> OverlapResult:
    """Compare two institutions' blinded token sets.

    Args:
        our_tokens: Tokens from one institution.
        their_tokens: Tokens from the other, same round salt and scope.
        scope: What was compared.
        institutions: The two institution identifiers.

    Returns:
        The overlap count and next-step guidance. No structure is revealed.
    """
    for side in (our_tokens, their_tokens):
        if len(side) > MAX_TOKENS_PER_ROUND:
            raise RegistryError(
                f"a round may carry at most {MAX_TOKENS_PER_ROUND} tokens per institution"
            )
    matched = set(our_tokens) & set(their_tokens)

    if not matched:
        guidance = (
            "No overlap. Nothing is disclosed to either institution, and no "
            "record of this check is kept."
        )
    else:
        guidance = (
            f"{len(matched)} overlapping entr"
            f"{'y' if len(matched) == 1 else 'ies'} found. Both technology "
            "transfer offices are notified that an overlap exists. Neither "
            "is told which compound, and neither researcher is notified: "
            "telling both labs would start a race to publish. If both "
            "offices consent, a brokered disclosure can follow, and a joint "
            "filing is usually better for both than a race."
        )

    return OverlapResult(
        overlap_count=len(matched),
        scope=scope,
        institutions=institutions,
        guidance=guidance,
    )


def broker_matches(our_tokens: Sequence[str], their_tokens: Sequence[str]) -> list[str]:
    """The matching tokens, for the broker only, after both sides consent.

    Never return this to either institution: see `OverlapResult`.
    """
    return sorted(set(our_tokens) & set(their_tokens))


def new_round_salt() -> str:
    """Generate a salt for one matching round."""
    return secrets.token_hex(32)


def priority_evidence(commitment: Commitment) -> str:
    """Human-readable statement of what a commitment proves.

    Args:
        commitment: The commitment to describe.

    Returns:
        A sentence for the researcher's records.
    """
    when: date = commitment.created_at.date()
    return (
        f"{commitment.institution_id} recorded a cryptographic commitment to "
        f"a structure on {when.isoformat()} "
        f"({commitment.scope.value} scope, digest "
        f"{commitment.digest[:16]}...). Revealing the structure and its "
        "nonce proves it was held on that date. This is evidence of "
        "possession, not a patent filing, and it does not establish a "
        "priority date."
    )
