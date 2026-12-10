/**
 * The analysis workspace: types, response parsing, and browser storage.
 *
 * Analyses are kept in this browser, not on a server. An unpublished
 * manuscript is the most sensitive thing a researcher owns, so the default
 * is that it stays on their machine; the only copy that leaves is the text
 * sent for one analysis, which the backend deletes when it finishes.
 */

export const WORKSPACE_KEY = "sanjeevani-workspace-v1";
const MAX_TITLE = 70;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type DetectionSource = "name" | "smiles" | "inchi";

export interface DetectedMolecule {
  name: string;
  smiles: string;
  inchikey: string;
  source: DetectionSource;
  start: number;
  end: number;
  evidence: string;
  label: string | null;
  mentions: number;
  formula: string;
  heavyAtoms: number;
}

export interface Detection {
  molecules: DetectedMolecule[];
  unresolvedLabels: string[];
  nameResolution: boolean;
  truncated: boolean;
}

export interface MoleculeProfile {
  smiles: string;
  inchikey: string;
  formula: string;
  molecularWeight: number;
  logp: number;
  tpsa: number;
  hbd: number;
  hba: number;
  rotatableBonds: number;
  rings: number;
  aromaticRings: number;
  heavyAtoms: number;
  lipinskiViolations: number;
  qed: number;
  saScore: number;
  murckoScaffold: string;
  hadSalt: boolean;
  strippedFragments: string[];
  svg: string;
}

export interface RouteStep {
  number: number;
  transformation: string;
  product: string;
  reactants: string[];
  confidence: number | null;
}

export interface RouteMaterial {
  smiles: string;
  inStock: boolean;
}

export interface SynthesisRoute {
  target: string;
  steps: RouteStep[];
  startingMaterials: RouteMaterial[];
  longestLinearSequence: number;
  score: number | null;
  solved: boolean;
}

export interface Hazard {
  smiles: string;
  rule: string;
  reason: string;
}

export type Verdict = "already_available" | "makeable" | "difficult" | "incomplete";

export interface Feasibility {
  verdict: Verdict;
  steps: number;
  materialsInStock: boolean;
  hazards: Hazard[];
  confidence: number;
  localSourcing: string;
  reasons: string[];
  caveats: string[];
}

export type RouteStatus = "ready" | "not_configured" | "no_routes_found";

export interface RouteResult {
  status: RouteStatus;
  message: string;
  routes: { route: SynthesisRoute; feasibility: Feasibility }[];
}

export interface SavedAnalysis {
  id: string;
  title: string;
  createdAt: string;
  text: string;
  detection: Detection;
  selectedInchikey: string | null;
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

class ShapeError extends Error {}

function record(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ShapeError(`${what} was not an object`);
  }
  return value as Record<string, unknown>;
}

function str(value: unknown, what: string): string {
  if (typeof value !== "string" || !value) throw new ShapeError(`${what} was missing`);
  return value;
}

function num(value: unknown, what: string): number {
  if (typeof value !== "number" || Number.isNaN(value)) throw new ShapeError(`${what} was not a number`);
  return value;
}

function list(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) throw new ShapeError(`${what} was not a list`);
  return value;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

const SOURCES: DetectionSource[] = ["name", "smiles", "inchi"];

export function parseDetection(body: unknown): Detection {
  const data = record(body, "detection");
  const molecules = list(data.molecules, "molecules").map((raw) => {
    const m = record(raw, "molecule");
    const source = str(m.source, "molecule source");
    if (!SOURCES.includes(source as DetectionSource)) throw new ShapeError("unknown detection source");
    return {
      name: str(m.name, "molecule name"),
      smiles: str(m.smiles, "molecule structure"),
      inchikey: str(m.inchikey, "molecule identity"),
      source: source as DetectionSource,
      start: num(m.start, "molecule start"),
      end: num(m.end, "molecule end"),
      evidence: typeof m.evidence === "string" ? m.evidence : "",
      label: typeof m.label === "string" ? m.label : null,
      mentions: typeof m.mentions === "number" ? m.mentions : 1,
      formula: typeof m.formula === "string" ? m.formula : "",
      heavyAtoms: typeof m.heavy_atoms === "number" ? m.heavy_atoms : 0,
    };
  });

  return {
    molecules,
    unresolvedLabels: strings(data.unresolved_labels),
    nameResolution: data.name_resolution !== false,
    truncated: data.truncated === true,
  };
}

export function parseProfile(body: unknown): MoleculeProfile {
  const p = record(body, "profile");
  return {
    smiles: str(p.smiles, "structure"),
    inchikey: str(p.inchikey, "identity key"),
    formula: str(p.formula, "formula"),
    molecularWeight: num(p.molecular_weight, "molecular weight"),
    logp: num(p.logp, "logP"),
    tpsa: num(p.tpsa, "TPSA"),
    hbd: num(p.hbd, "donors"),
    hba: num(p.hba, "acceptors"),
    rotatableBonds: num(p.rotatable_bonds, "rotatable bonds"),
    rings: num(p.rings, "rings"),
    aromaticRings: num(p.aromatic_rings, "aromatic rings"),
    heavyAtoms: num(p.heavy_atoms, "heavy atoms"),
    lipinskiViolations: num(p.lipinski_violations, "Lipinski violations"),
    qed: num(p.qed, "QED"),
    saScore: num(p.sa_score, "synthetic accessibility"),
    murckoScaffold: typeof p.murcko_scaffold === "string" ? p.murcko_scaffold : "",
    hadSalt: p.had_salt === true,
    strippedFragments: strings(p.stripped_fragments),
    svg: typeof p.svg === "string" ? p.svg : "",
  };
}

const STATUSES: RouteStatus[] = ["ready", "not_configured", "no_routes_found"];
const VERDICTS: Verdict[] = ["already_available", "makeable", "difficult", "incomplete"];

function parseRoute(raw: unknown): SynthesisRoute {
  const r = record(raw, "route");
  return {
    target: str(r.target, "route target"),
    steps: list(r.steps, "route steps").map((rawStep) => {
      const s = record(rawStep, "step");
      return {
        number: num(s.number, "step number"),
        transformation: str(s.transformation, "step name"),
        product: typeof s.product === "string" ? s.product : "",
        reactants: strings(s.reactants),
        confidence: typeof s.confidence === "number" ? s.confidence : null,
      };
    }),
    startingMaterials: list(r.starting_materials, "starting materials").map((rawMaterial) => {
      const m = record(rawMaterial, "starting material");
      return { smiles: str(m.smiles, "material structure"), inStock: m.in_stock === true };
    }),
    longestLinearSequence: num(r.longest_linear_sequence, "step count"),
    score: typeof r.score === "number" ? r.score : null,
    solved: r.solved === true,
  };
}

function parseFeasibility(raw: unknown): Feasibility {
  const f = record(raw, "feasibility");
  const verdict = str(f.verdict, "verdict");
  if (!VERDICTS.includes(verdict as Verdict)) throw new ShapeError("unknown feasibility verdict");
  return {
    verdict: verdict as Verdict,
    steps: num(f.steps, "steps"),
    materialsInStock: f.materials_in_stock === true,
    hazards: list(f.hazards ?? [], "hazards").map((rawHazard) => {
      const h = record(rawHazard, "hazard");
      return {
        smiles: typeof h.smiles === "string" ? h.smiles : "",
        rule: str(h.rule, "hazard rule"),
        reason: str(h.reason, "hazard reason"),
      };
    }),
    confidence: typeof f.confidence === "number" ? f.confidence : 0,
    localSourcing: typeof f.local_sourcing === "string" ? f.local_sourcing : "unknown",
    reasons: strings(f.reasons),
    caveats: strings(f.caveats),
  };
}

export function parseRoutes(body: unknown): RouteResult {
  const data = record(body, "route result");
  const status = str(data.status, "status");
  if (!STATUSES.includes(status as RouteStatus)) throw new ShapeError("unknown route status");
  return {
    status: status as RouteStatus,
    message: typeof data.message === "string" ? data.message : "",
    routes: list(data.routes ?? [], "routes").map((raw) => {
      const entry = record(raw, "route entry");
      return { route: parseRoute(entry.route), feasibility: parseFeasibility(entry.feasibility) };
    }),
  };
}

/**
 * Let an RDKit drawing through, or nothing.
 *
 * The SVG is rendered as markup, so it is checked rather than trusted: a
 * plain `<svg>` with no script, no event handler, no external reference and
 * no embedded HTML.
 */
export function safeStructureSvg(svg: string): string | null {
  const trimmed = svg.trim();
  if (!trimmed.startsWith("<svg") || !trimmed.endsWith("</svg>")) return null;
  if (/<\s*(script|foreignObject|iframe|image|use)\b/i.test(trimmed)) return null;
  if (/\son\w+\s*=/i.test(trimmed)) return null;
  if (/(javascript:|data:text\/html)/i.test(trimmed)) return null;
  return trimmed;
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

function readAll(): SavedAnalysis[] {
  try {
    const raw = window.localStorage.getItem(WORKSPACE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (a): a is SavedAnalysis =>
        typeof a === "object" && a !== null && typeof (a as SavedAnalysis).id === "string",
    );
  } catch {
    // Blocked, or something else wrote nonsense to the key. An unreadable
    // workspace is an empty one, never a crash.
    return [];
  }
}

function writeAll(analyses: SavedAnalysis[]): void {
  try {
    window.localStorage.setItem(WORKSPACE_KEY, JSON.stringify(analyses));
  } catch {
    // Private window, or the quota is full. The analysis still works for
    // this visit; it just will not be here next time.
  }
}

export function listAnalyses(): SavedAnalysis[] {
  return readAll().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function readAnalysis(id: string): SavedAnalysis | null {
  return readAll().find((a) => a.id === id) ?? null;
}

export function saveAnalysis(analysis: SavedAnalysis): void {
  writeAll([analysis, ...readAll().filter((a) => a.id !== analysis.id)]);
}

export function deleteAnalysis(id: string): void {
  writeAll(readAll().filter((a) => a.id !== id));
}

export function newAnalysisId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * A name for the analysis.
 *
 * A heading or a short first line is the best name. A methods section has
 * neither, so the molecules found name it instead, which beats a truncated
 * slice of a sentence.
 */
export function titleFor(text: string, moleculeNames: string[] = []): string {
  const line = text
    .split("\n")
    .map((l) => l.replace(/^#+\s*/, "").trim())
    .find((l) => l.length > 2);

  if (line && line.length <= MAX_TITLE) return line;

  const [first, ...rest] = moleculeNames;
  if (first) return rest.length ? `${first} and ${rest.length} others` : first;

  if (!line) return "Untitled analysis";
  return `${line.slice(0, MAX_TITLE - 1).trimEnd()}…`;
}
