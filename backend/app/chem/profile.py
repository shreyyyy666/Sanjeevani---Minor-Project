"""Molecule profile: what the workspace shows for one detected structure.

Identity (InChIKey, formula, scaffold), drug-likeness (Lipinski, TPSA, QED),
how hard it is to make (synthetic accessibility), and a 2D drawing.

All computed locally with RDKit: a structure from an unpublished paper never
leaves the machine.
"""

from __future__ import annotations

import os
import sys
from dataclasses import asdict, dataclass, field
from functools import lru_cache

from rdkit import Chem, RDConfig
from rdkit.Chem import QED, Crippen, Descriptors, Lipinski, rdMolDescriptors
from rdkit.Chem.Draw import rdMolDraw2D

from app.chem.structures import normalise, parse_molecule


@lru_cache(maxsize=1)
def _sascorer():
    """RDKit ships the Ertl-Schuffenhauer SA score as a contrib module."""
    path = os.path.join(RDConfig.RDContribDir, "SA_Score")
    if path not in sys.path:
        sys.path.append(path)
    import sascorer  # type: ignore[import-not-found]

    return sascorer


@dataclass(slots=True)
class MoleculeProfile:
    """Everything the molecule panel displays.

    Attributes:
        smiles: Canonical SMILES of the normalised parent.
        inchikey: Full InChIKey.
        formula: Molecular formula.
        molecular_weight: g/mol.
        logp: Crippen logP.
        tpsa: Topological polar surface area, in square angstroms.
        hbd: Hydrogen bond donors.
        hba: Hydrogen bond acceptors.
        rotatable_bonds: Rotatable bond count.
        rings: Ring count.
        aromatic_rings: Aromatic ring count.
        heavy_atoms: Heavy atom count.
        lipinski_violations: Rule-of-five violations, 0 to 4.
        qed: Quantitative estimate of drug-likeness, 0 to 1.
        sa_score: Synthetic accessibility, 1 (easy) to 10 (very hard).
        murcko_scaffold: Core scaffold SMILES.
        had_salt: True when counter-ions or solvent were stripped.
        stripped_fragments: What was stripped.
        svg: 2D depiction, monochrome, drawn in currentColor.
    """

    smiles: str
    inchikey: str
    formula: str
    molecular_weight: float
    logp: float
    tpsa: float
    hbd: int
    hba: int
    rotatable_bonds: int
    rings: int
    aromatic_rings: int
    heavy_atoms: int
    lipinski_violations: int
    qed: float
    sa_score: float
    murcko_scaffold: str
    had_salt: bool = False
    stripped_fragments: list[str] = field(default_factory=list)
    svg: str = ""

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


def depict(mol: Chem.Mol, width: int = 320, height: int = 240) -> str:
    """Draw a molecule as an inline SVG that inherits the page's text colour.

    Monochrome on purpose: coloured heteroatoms (pure blue N, red O) fail
    contrast on the dark theme, and the drawing should read as part of the
    page, not a pasted image.
    """
    drawer = rdMolDraw2D.MolDraw2DSVG(width, height)
    options = drawer.drawOptions()
    options.clearBackground = False
    options.useBWAtomPalette()
    options.bondLineWidth = 1.5
    options.padding = 0.08
    rdMolDraw2D.PrepareAndDrawMolecule(drawer, mol)
    drawer.FinishDrawing()
    svg = drawer.GetDrawingText()
    # Drop the XML prolog and make every stroke and fill follow currentColor.
    svg = svg[svg.index("<svg") :]
    return svg.replace("#000000", "currentColor").replace("#FFFFFF", "none")


def profile_molecule(smiles: str) -> MoleculeProfile:
    """Build the full profile for one structure.

    Args:
        smiles: Any structure `parse_molecule` accepts.

    Returns:
        The profile of the normalised parent structure.

    Raises:
        StructureError: If the structure can't be parsed or normalised.
    """
    keys = normalise(smiles)
    mol = parse_molecule(keys.smiles)

    mw = Descriptors.MolWt(mol)
    logp = Crippen.MolLogP(mol)
    hbd = Lipinski.NumHDonors(mol)
    hba = Lipinski.NumHAcceptors(mol)
    violations = sum([mw > 500, logp > 5, hbd > 5, hba > 10])

    return MoleculeProfile(
        smiles=keys.smiles,
        inchikey=keys.inchikey,
        formula=keys.formula,
        molecular_weight=round(mw, 2),
        logp=round(logp, 2),
        tpsa=round(rdMolDescriptors.CalcTPSA(mol), 1),
        hbd=hbd,
        hba=hba,
        rotatable_bonds=rdMolDescriptors.CalcNumRotatableBonds(mol),
        rings=rdMolDescriptors.CalcNumRings(mol),
        aromatic_rings=rdMolDescriptors.CalcNumAromaticRings(mol),
        heavy_atoms=mol.GetNumHeavyAtoms(),
        lipinski_violations=int(violations),
        qed=round(QED.qed(mol), 3),
        sa_score=round(_sascorer().calculateScore(mol), 2),
        murcko_scaffold=keys.murcko_scaffold,
        had_salt=keys.had_salt,
        stripped_fragments=keys.stripped_fragments,
        svg=depict(mol),
    )
