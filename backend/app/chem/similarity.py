"""Structure fingerprints and similarity.

Keyword search is the wrong tool for novelty: two papers can describe the
same compound with different names. These fingerprints let us ask the real
question -- "is this structure, or something in its series, already in the
prior art?" -- and also let a structure be looked up as a vector alongside
text embeddings in Qdrant.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

import numpy as np
from rdkit import Chem, DataStructs
from rdkit.Chem import rdFingerprintGenerator

from app.chem.structures import NormalisedStructure, parse_molecule
from app.config import get_settings


class MatchKind(StrEnum):
    """How a candidate relates to the query structure."""

    EXACT = "exact"  # same InChIKey: identical compound
    STEREO_OR_TAUTOMER = "stereo_or_tautomer"  # same skeleton, different form
    SAME_SCAFFOLD = "same_scaffold"  # same Murcko core, likely same series
    CLOSE_ANALOGUE = "close_analogue"  # Tanimoto >= hit threshold
    RELATED = "related"  # Tanimoto >= watch threshold
    UNRELATED = "unrelated"


@dataclass(slots=True)
class SimilarityHit:
    """A prior-art structure that resembles the query."""

    reference_id: str
    kind: MatchKind
    tanimoto: float
    reference_smiles: str
    # Set when the hit came from a patent rather than a paper.
    patent_number: str | None = None


def _generator():
    s = get_settings()
    return rdFingerprintGenerator.GetMorganGenerator(
        radius=s.morgan_radius, fpSize=s.morgan_bits
    )


def morgan_fingerprint(mol_or_smiles: Chem.Mol | str):
    """Return the ECFP4-style bit vector used for all similarity work.

    Args:
        mol_or_smiles: An RDKit molecule or a SMILES string.

    Returns:
        An RDKit ExplicitBitVect.
    """
    mol = (
        parse_molecule(mol_or_smiles)
        if isinstance(mol_or_smiles, str)
        else mol_or_smiles
    )
    return _generator().GetFingerprint(mol)


def fingerprint_vector(mol_or_smiles: Chem.Mol | str) -> np.ndarray:
    """Return the fingerprint as a float32 numpy array.

    Qdrant stores this in a named `structure` vector so one query can retrieve
    both text chunks and structurally similar compounds.
    """
    fp = morgan_fingerprint(mol_or_smiles)
    arr = np.zeros((get_settings().morgan_bits,), dtype=np.float32)
    DataStructs.ConvertToNumpyArray(fp, arr)
    return arr


def tanimoto(a: Chem.Mol | str, b: Chem.Mol | str) -> float:
    """Tanimoto similarity between two structures, 0.0 to 1.0."""
    return round(
        DataStructs.TanimotoSimilarity(morgan_fingerprint(a), morgan_fingerprint(b)), 4
    )


def classify_match(
    query: NormalisedStructure,
    candidate: NormalisedStructure,
    *,
    score: float | None = None,
) -> tuple[MatchKind, float]:
    """Decide how a candidate relates to the query, strongest relation first.

    Args:
        query: The researcher's normalised structure.
        candidate: A normalised prior-art structure.
        score: Precomputed Tanimoto, if the caller already has it.

    Returns:
        A (kind, tanimoto) pair.
    """
    s = get_settings()
    sim = score if score is not None else tanimoto(query.smiles, candidate.smiles)

    if query.inchikey == candidate.inchikey:
        return MatchKind.EXACT, sim
    if query.skeleton_key == candidate.skeleton_key:
        return MatchKind.STEREO_OR_TAUTOMER, sim
    if query.murcko_scaffold and query.murcko_scaffold == candidate.murcko_scaffold:
        return MatchKind.SAME_SCAFFOLD, sim
    if sim >= s.similarity_hit_threshold:
        return MatchKind.CLOSE_ANALOGUE, sim
    if sim >= s.similarity_watch_threshold:
        return MatchKind.RELATED, sim
    return MatchKind.UNRELATED, sim


def substructure_matches(query_smarts: str, candidate_smiles: str) -> bool:
    """True when the candidate contains the query substructure.

    Used to test a candidate against a Markush claim's core once that core has
    been turned into SMARTS.

    Args:
        query_smarts: SMARTS pattern for the claimed core.
        candidate_smiles: SMILES of the structure being checked.
    """
    pattern = Chem.MolFromSmarts(query_smarts)
    target = Chem.MolFromSmiles(candidate_smiles)
    if pattern is None or target is None:
        return False
    return target.HasSubstructMatch(pattern)
