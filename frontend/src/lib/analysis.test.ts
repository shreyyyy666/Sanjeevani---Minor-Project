import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  WORKSPACE_KEY,
  deleteAnalysis,
  listAnalyses,
  newAnalysisId,
  parseDetection,
  parseProfile,
  parseRoutes,
  readAnalysis,
  safeStructureSvg,
  saveAnalysis,
  titleFor,
  type SavedAnalysis,
} from "@/lib/analysis";

const DETECTION = {
  molecules: [
    {
      name: "4-chloroquinazoline",
      smiles: "Clc1ncnc2ccccc12",
      inchikey: "AAAAAAAAAAAAAA-UHFFFAOYSA-N",
      source: "name",
      start: 12,
      end: 31,
      evidence: "We prepared 4-chloroquinazoline (3a)",
      label: "3a",
      mentions: 2,
      formula: "C8H5ClN2",
      heavy_atoms: 11,
    },
  ],
  unresolved_labels: ["7b"],
  name_resolution: true,
  truncated: false,
};

const PROFILE = {
  smiles: "CC(=O)Oc1ccccc1C(=O)O",
  inchikey: "BSYNRYMUTXBXSQ-UHFFFAOYSA-N",
  formula: "C9H8O4",
  molecular_weight: 180.16,
  logp: 1.31,
  tpsa: 63.6,
  hbd: 1,
  hba: 3,
  rotatable_bonds: 2,
  rings: 1,
  aromatic_rings: 1,
  heavy_atoms: 13,
  lipinski_violations: 0,
  qed: 0.55,
  sa_score: 1.63,
  murcko_scaffold: "c1ccccc1",
  had_salt: false,
  stripped_fragments: [],
  svg: "<svg viewBox='0 0 10 10'><path d='M0 0'/></svg>",
};

function analysis(overrides: Partial<SavedAnalysis> = {}): SavedAnalysis {
  return {
    id: "a1",
    title: "Quinazoline paper",
    createdAt: "2026-12-10T10:00:00.000Z",
    text: "We prepared 4-chloroquinazoline (3a).",
    detection: parseDetection(DETECTION),
    selectedInchikey: null,
    ...overrides,
  };
}

describe("parseDetection", () => {
  it("renames the backend's fields and keeps the evidence", () => {
    const detection = parseDetection(DETECTION);
    expect(detection.molecules[0]).toMatchObject({
      name: "4-chloroquinazoline",
      heavyAtoms: 11,
      mentions: 2,
      label: "3a",
    });
    expect(detection.unresolvedLabels).toEqual(["7b"]);
    expect(detection.nameResolution).toBe(true);
  });

  it("accepts a result with nothing in it", () => {
    const detection = parseDetection({ molecules: [], unresolved_labels: [] });
    expect(detection.molecules).toEqual([]);
  });

  it("rejects a malformed payload instead of rendering half a result", () => {
    expect(() => parseDetection(null)).toThrow();
    expect(() => parseDetection({ molecules: "nope" })).toThrow();
    expect(() => parseDetection({ molecules: [{ name: "x" }] })).toThrow();
  });
});

describe("parseProfile", () => {
  it("maps every number the panel shows", () => {
    const profile = parseProfile(PROFILE);
    expect(profile).toMatchObject({
      formula: "C9H8O4",
      molecularWeight: 180.16,
      rotatableBonds: 2,
      lipinskiViolations: 0,
      saScore: 1.63,
    });
  });

  it("rejects a payload with no structure", () => {
    expect(() => parseProfile({ ...PROFILE, inchikey: "" })).toThrow();
  });
});

describe("parseRoutes", () => {
  it("reads a ready result with its feasibility", () => {
    const result = parseRoutes({
      status: "ready",
      message: "",
      routes: [
        {
          route: {
            target: "CCO",
            steps: [
              { number: 1, transformation: "Esterification", product: "CCO", reactants: ["CO"], confidence: 0.4 },
            ],
            starting_materials: [{ smiles: "CO", in_stock: true }],
            longest_linear_sequence: 1,
            score: 0.9,
            solved: true,
          },
          feasibility: {
            verdict: "makeable",
            steps: 1,
            materials_in_stock: true,
            hazards: [{ smiles: "O=P(Cl)(Cl)Cl", rule: "phosphoryl_halide", reason: "Reacts with water." }],
            confidence: 0.86,
            local_sourcing: "unknown",
            reasons: ["1 step(s)."],
            caveats: ["A chemist must read the route."],
          },
        },
      ],
    });
    expect(result.status).toBe("ready");
    expect(result.routes[0].route.steps[0].transformation).toBe("Esterification");
    expect(result.routes[0].feasibility.hazards[0].rule).toBe("phosphoryl_halide");
    expect(result.routes[0].feasibility.localSourcing).toBe("unknown");
  });

  it("keeps the message when there is no backend, and finds no routes", () => {
    const result = parseRoutes({ status: "not_configured", message: "Install AiZynthFinder.", routes: [] });
    expect(result.status).toBe("not_configured");
    expect(result.message).toContain("AiZynthFinder");
    expect(result.routes).toEqual([]);
  });

  it("rejects an unknown status", () => {
    expect(() => parseRoutes({ status: "fine", routes: [] })).toThrow();
  });
});

describe("safeStructureSvg", () => {
  it("passes an RDKit drawing through", () => {
    expect(safeStructureSvg(PROFILE.svg)).toContain("<svg");
  });

  it("refuses anything that is not a plain SVG", () => {
    expect(safeStructureSvg("<script>alert(1)</script>")).toBeNull();
    expect(safeStructureSvg("<svg><script>alert(1)</script></svg>")).toBeNull();
    expect(safeStructureSvg("<svg onload='alert(1)'></svg>")).toBeNull();
    expect(safeStructureSvg("<svg><foreignObject><b>x</b></foreignObject></svg>")).toBeNull();
    expect(safeStructureSvg("")).toBeNull();
  });
});

describe("workspace storage", () => {
  beforeEach(() => window.localStorage.clear());

  it("starts empty", () => {
    expect(listAnalyses()).toEqual([]);
  });

  it("saves and reads one analysis back", () => {
    saveAnalysis(analysis());
    expect(listAnalyses()).toHaveLength(1);
    expect(readAnalysis("a1")?.title).toBe("Quinazoline paper");
  });

  it("lists the newest first", () => {
    saveAnalysis(analysis({ id: "old", createdAt: "2026-12-01T00:00:00.000Z" }));
    saveAnalysis(analysis({ id: "new", createdAt: "2026-12-09T00:00:00.000Z" }));
    expect(listAnalyses().map((a) => a.id)).toEqual(["new", "old"]);
  });

  it("replaces an analysis saved again under the same id", () => {
    saveAnalysis(analysis());
    saveAnalysis(analysis({ title: "Renamed" }));
    expect(listAnalyses()).toHaveLength(1);
    expect(readAnalysis("a1")?.title).toBe("Renamed");
  });

  it("deletes one, and deleting removes the manuscript text too", () => {
    saveAnalysis(analysis());
    deleteAnalysis("a1");
    expect(listAnalyses()).toEqual([]);
    expect(window.localStorage.getItem(WORKSPACE_KEY) ?? "").not.toContain("quinazoline");
  });

  it("survives storage being unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(listAnalyses()).toEqual([]);
    expect(() => saveAnalysis(analysis())).not.toThrow();
  });

  it("ignores corrupted storage rather than crashing the workspace", () => {
    window.localStorage.setItem(WORKSPACE_KEY, "{not json");
    expect(listAnalyses()).toEqual([]);
  });

  it("gives every analysis a distinct id", () => {
    expect(newAnalysisId()).not.toBe(newAnalysisId());
  });
});

describe("titleFor", () => {
  it("uses the first meaningful line of the text", () => {
    expect(titleFor("# Synthesis of quinazoline derivatives\n\nWe report...")).toBe(
      "Synthesis of quinazoline derivatives",
    );
  });

  it("shortens a long first line", () => {
    expect(titleFor("x".repeat(200)).length).toBeLessThanOrEqual(70);
  });

  it("falls back when there is no usable line", () => {
    expect(titleFor("   ")).toBe("Untitled analysis");
  });

  it("names the molecules when the text has no title line", () => {
    const prose = "To a stirred solution of 4-chloroquinazoline in POCl3 was added the aniline at room temperature.";
    expect(titleFor(prose, ["4-chloroquinazoline"])).toBe("4-chloroquinazoline");
    expect(titleFor(prose, ["4-chloroquinazoline", "aniline", "ethanol"])).toBe("4-chloroquinazoline and 2 others");
  });

  it("still prefers a real title line over the molecule names", () => {
    expect(titleFor("# Synthesis of quinazolines\n\nWe report...", ["ethanol"])).toBe(
      "Synthesis of quinazolines",
    );
  });
});
