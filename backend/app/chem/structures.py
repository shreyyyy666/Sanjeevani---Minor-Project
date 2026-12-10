"""Structure normalisation and identity keys.

Novelty questions are decided on *normalised* structures. Two records that
differ only by salt form, tautomer, charge or drawing style are the same
compound for prior-art purposes, so everything downstream (vector metadata,
registry hashes, exact-match lookups) is keyed on the output of this module.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from rdkit import Chem, RDLogger
from rdkit.Chem import Descriptors
from rdkit.Chem.MolStandardize import rdMolStandardize
from rdkit.Chem.Scaffolds import MurckoScaffold

RDLogger.DisableLog("rdApp.*")


class StructureError(ValueError):
    """Raised when a structure cannot be parsed or normalised."""


@dataclass(slots=True)
class NormalisedStructure:
    """One compound, reduced to comparable identifiers.

    Attributes:
        smiles: Canonical SMILES of the parent (desalted, neutral) structure.
        inchikey: Full InChIKey. Exact-match identity, stereochemistry included.
        skeleton_key: First InChIKey block. Matches stereoisomers and
            tautomers of each other -- the right granularity for "has anyone
            claimed this compound at all?".
        murcko_scaffold: Bemis-Murcko scaffold SMILES. Groups a chemical
            series, which is what a Markush claim usually covers.
        formula: Molecular formula of the parent.
        molecular_weight: Average mass of the parent, in g/mol.
        had_salt: True when counter-ions or solvent were stripped. A salt of a
            known drug is a Section 3(d) flag.
        stripped_fragments: SMILES of whatever was removed.
        is_single_atom: True for lone atoms/ions, which are never novel.
    """

    smiles: str
    inchikey: str
    skeleton_key: str
    murcko_scaffold: str
    formula: str
    molecular_weight: float
    had_salt: bool = False
    stripped_fragments: list[str] = field(default_factory=list)
    is_single_atom: bool = False


_UNCHARGER = rdMolStandardize.Uncharger()
_LARGEST_FRAGMENT = rdMolStandardize.LargestFragmentChooser()
_TAUTOMER_ENUMERATOR = rdMolStandardize.TautomerEnumerator()


def parse_molecule(text: str) -> Chem.Mol:
    """Parse SMILES, InChI or a molblock into an RDKit molecule.

    Args:
        text: A SMILES string, an InChI string, or a V2000/V3000 molblock.

    Returns:
        The parsed molecule, without normalisation.

    Raises:
        StructureError: If the input is empty or unparseable.
    """
    raw = text.strip()
    if not raw:
        raise StructureError("empty structure input")

    mol: Chem.Mol | None = None
    if raw.startswith("InChI="):
        mol = Chem.MolFromInchi(raw, sanitize=True, removeHs=True)
    elif "\n" in raw and ("V2000" in raw or "V3000" in raw or "M  END" in raw):
        mol = Chem.MolFromMolBlock(raw, sanitize=True, removeHs=True)
    else:
        mol = Chem.MolFromSmiles(raw)

    if mol is None:
        raise StructureError(f"could not parse structure: {raw[:80]!r}")
    return mol


def normalise(mol_or_text: Chem.Mol | str) -> NormalisedStructure:
    """Reduce a structure to its comparable identifiers.

    The pipeline is: sanitise -> remove explicit Hs -> strip salts and solvent
    -> neutralise charges -> canonical tautomer -> keys.

    Args:
        mol_or_text: An RDKit molecule, or text accepted by `parse_molecule`.

    Returns:
        The normalised structure.

    Raises:
        StructureError: If parsing or normalisation fails.
    """
    mol = parse_molecule(mol_or_text) if isinstance(mol_or_text, str) else mol_or_text
    if mol is None:
        raise StructureError("no molecule supplied")

    try:
        mol = rdMolStandardize.Cleanup(mol)
    except Exception as exc:  # RDKit raises bare exceptions here
        raise StructureError(f"cleanup failed: {exc}") from exc

    fragments = Chem.GetMolFrags(mol, asMols=True, sanitizeFrags=True)
    parent = mol
    stripped: list[str] = []
    if len(fragments) > 1:
        parent = _LARGEST_FRAGMENT.choose(mol)
        parent_key = Chem.MolToSmiles(parent)
        for frag in fragments:
            frag_smiles = Chem.MolToSmiles(frag)
            if frag_smiles != parent_key:
                stripped.append(frag_smiles)

    try:
        parent = _UNCHARGER.uncharge(parent)
        parent = _TAUTOMER_ENUMERATOR.Canonicalize(parent)
        Chem.SanitizeMol(parent)
    except Exception as exc:
        raise StructureError(f"normalisation failed: {exc}") from exc

    inchikey = Chem.MolToInchiKey(parent)
    if not inchikey:
        raise StructureError("could not compute InChIKey")

    scaffold = ""
    try:
        scaffold_mol = MurckoScaffold.GetScaffoldForMol(parent)
        if scaffold_mol is not None and scaffold_mol.GetNumAtoms():
            scaffold = Chem.MolToSmiles(scaffold_mol)
    except Exception:
        scaffold = ""  # acyclic compounds have no Murcko scaffold

    return NormalisedStructure(
        smiles=Chem.MolToSmiles(parent),
        inchikey=inchikey,
        skeleton_key=inchikey.split("-")[0],
        murcko_scaffold=scaffold,
        formula=Chem.rdMolDescriptors.CalcMolFormula(parent),
        molecular_weight=round(Descriptors.MolWt(parent), 3),
        had_salt=bool(stripped),
        stripped_fragments=sorted(stripped),
        is_single_atom=parent.GetNumHeavyAtoms() <= 1,
    )


def try_normalise(text: str) -> NormalisedStructure | None:
    """Normalise, returning None instead of raising.

    Useful when sweeping machine-extracted structures, where a proportion are
    expected to be garbage and should simply be dropped for human review.
    """
    try:
        return normalise(text)
    except (StructureError, Exception):
        return None
