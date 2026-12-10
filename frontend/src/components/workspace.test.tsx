import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AnalysisView } from "@/components/workspace/AnalysisView";
import { NewAnalysisForm } from "@/components/workspace/NewAnalysisForm";
import { WorkspaceIndex } from "@/components/workspace/WorkspaceIndex";
import { listAnalyses, parseDetection, saveAnalysis, type SavedAnalysis } from "@/lib/analysis";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }), usePathname: () => "/workspace" }));

const DETECT_BODY = {
  molecules: [
    {
      name: "4-chloroquinazoline",
      smiles: "Clc1ncnc2ccccc12",
      inchikey: "AAA-UHFFFAOYSA-N",
      source: "name",
      start: 12,
      end: 31,
      evidence: "We prepared 4-chloroquinazoline (3a)",
      label: "3a",
      mentions: 2,
      formula: "C8H5ClN2",
      heavy_atoms: 11,
    },
    {
      name: "3-ethynylaniline",
      smiles: "C#Cc1cccc(N)c1",
      inchikey: "BBB-UHFFFAOYSA-N",
      source: "name",
      start: 48,
      end: 63,
      evidence: "coupled it with 3-ethynylaniline",
      label: null,
      mentions: 1,
      formula: "C8H7N",
      heavy_atoms: 9,
    },
  ],
  unresolved_labels: ["7b"],
  name_resolution: true,
  truncated: false,
};

const PROFILE_BODY = {
  smiles: "Clc1ncnc2ccccc12",
  inchikey: "AAA-UHFFFAOYSA-N",
  formula: "C8H5ClN2",
  molecular_weight: 164.59,
  logp: 2.11,
  tpsa: 25.8,
  hbd: 0,
  hba: 2,
  rotatable_bonds: 0,
  rings: 2,
  aromatic_rings: 2,
  heavy_atoms: 11,
  lipinski_violations: 0,
  qed: 0.62,
  sa_score: 1.84,
  murcko_scaffold: "c1ccc2ncncc2c1",
  had_salt: false,
  stripped_fragments: [],
  svg: "<svg viewBox='0 0 10 10'><path d='M0 0 L10 10'/></svg>",
};

function savedAnalysis(overrides: Partial<SavedAnalysis> = {}): SavedAnalysis {
  return {
    id: "a1",
    title: "Quinazoline paper",
    createdAt: "2026-12-10T10:00:00.000Z",
    text: "We prepared 4-chloroquinazoline (3a) and coupled it with 3-ethynylaniline to give 7b.",
    detection: parseDetection(DETECT_BODY),
    selectedInchikey: null,
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  window.localStorage.clear();
  push.mockClear();
});

describe("NewAnalysisForm", () => {
  it("asks for the text with a visible label and one primary button", () => {
    render(<NewAnalysisForm />);
    expect(screen.getByLabelText(/paste the text/i)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Find the molecules" })).toHaveLength(1);
  });

  it("says where the text goes before anyone pastes a manuscript", () => {
    render(<NewAnalysisForm />);
    expect(screen.getByText(/deleted when the analysis finishes/i)).toBeInTheDocument();
  });

  it("refuses an empty submission without calling the server", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, "fetch");
    render(<NewAnalysisForm />);
    await user.click(screen.getByRole("button", { name: "Find the molecules" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/paste some text/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("analyses the text, saves it and opens the analysis", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse(DETECT_BODY));
    render(<NewAnalysisForm />);

    await user.type(screen.getByLabelText(/paste the text/i), "We prepared 4-chloroquinazoline (3a).");
    await user.click(screen.getByRole("button", { name: "Find the molecules" }));

    await waitFor(() => expect(push).toHaveBeenCalled());
    const saved = listAnalyses();
    expect(saved).toHaveLength(1);
    expect(saved[0].detection.molecules).toHaveLength(2);
    expect(push).toHaveBeenCalledWith(`/workspace/${saved[0].id}`);
  });

  it("shows a skeleton while the server reads the text", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
    render(<NewAnalysisForm />);
    await user.type(screen.getByLabelText(/paste the text/i), "Some chemistry.");
    await user.click(screen.getByRole("button", { name: "Find the molecules" }));
    expect(screen.getByTestId("detect-skeleton")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /reading/i })).toBeDisabled();
  });

  it("keeps the text and explains when the server fails", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ error: "Try again in a minute." }, 502));
    render(<NewAnalysisForm />);
    await user.type(screen.getByLabelText(/paste the text/i), "Some chemistry.");
    await user.click(screen.getByRole("button", { name: "Find the molecules" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/try again/i);
    expect(screen.getByLabelText(/paste the text/i)).toHaveValue("Some chemistry.");
    expect(listAnalyses()).toEqual([]);
  });

  it("says plainly when nothing was found rather than opening an empty analysis", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ molecules: [], unresolved_labels: [], name_resolution: true }),
    );
    render(<NewAnalysisForm />);
    await user.type(screen.getByLabelText(/paste the text/i), "No chemistry here at all.");
    await user.click(screen.getByRole("button", { name: "Find the molecules" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/no molecules/i);
    expect(push).not.toHaveBeenCalled();
  });
});

describe("WorkspaceIndex", () => {
  it("offers a way to start when there is nothing yet", () => {
    render(<WorkspaceIndex />);
    expect(screen.getByRole("link", { name: /start an analysis/i })).toHaveAttribute("href", "/workspace/new");
    expect(screen.getByText(/nothing here yet/i)).toBeInTheDocument();
  });

  it("lists saved analyses with what they found", async () => {
    saveAnalysis(savedAnalysis());
    render(<WorkspaceIndex />);
    const item = await screen.findByRole("listitem");
    expect(within(item).getByRole("link", { name: /quinazoline paper/i })).toHaveAttribute("href", "/workspace/a1");
    expect(within(item).getByText(/2 molecules/i)).toBeInTheDocument();
  });

  it("deletes an analysis after asking", async () => {
    const user = userEvent.setup();
    saveAnalysis(savedAnalysis());
    render(<WorkspaceIndex />);

    await user.click(await screen.findByRole("button", { name: /delete/i }));
    const dialog = screen.getByRole("dialog", { name: /delete this analysis/i });
    await user.click(within(dialog).getByRole("button", { name: "Delete it" }));

    expect(listAnalyses()).toEqual([]);
    expect(screen.getByText(/nothing here yet/i)).toBeInTheDocument();
  });

  it("says the work lives in this browser", () => {
    render(<WorkspaceIndex />);
    expect(screen.getByText(/this browser/i)).toBeInTheDocument();
  });
});

describe("AnalysisView", () => {
  it("lists every molecule found, with its label and mentions", () => {
    render(<AnalysisView analysis={savedAnalysis()} />);
    const list = screen.getByRole("list", { name: /molecules found/i });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).getByText("3a")).toBeInTheDocument();
  });

  it("reports labels that still need a structure", () => {
    render(<AnalysisView analysis={savedAnalysis()} />);
    const panel = screen.getByRole("region", { name: /needs a structure/i });
    expect(within(panel).getByText("7b")).toBeInTheDocument();
  });

  it("profiles the first molecule without being asked", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse(PROFILE_BODY));
    render(<AnalysisView analysis={savedAnalysis()} />);
    expect(await screen.findByText("C8H5ClN2")).toBeInTheDocument();
    expect(screen.getByText("164.59")).toBeInTheDocument();
    expect(screen.getByTestId("structure-drawing").querySelector("svg")).not.toBeNull();
  });

  it("refuses to render a drawing that is not a plain SVG", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ ...PROFILE_BODY, svg: "<svg><script>alert(1)</script></svg>" }),
    );
    render(<AnalysisView analysis={savedAnalysis()} />);
    await screen.findByText("C8H5ClN2");
    expect(screen.queryByTestId("structure-drawing")).not.toBeInTheDocument();
    expect(document.querySelector("script")).toBeNull();
  });

  it("switches molecule when another is picked", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse(PROFILE_BODY));
    render(<AnalysisView analysis={savedAnalysis()} />);
    await screen.findByText("C8H5ClN2");

    await user.click(screen.getByRole("button", { name: /3-ethynylaniline/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]!.body))).toEqual({ smiles: "C#Cc1cccc(N)c1" });
  });

  it("only searches for a route when asked, because the search is expensive", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse(PROFILE_BODY));
    render(<AnalysisView analysis={savedAnalysis()} />);
    await screen.findByText("C8H5ClN2");
    expect(fetchMock.mock.calls.every(([url]) => !String(url).includes("routes"))).toBe(true);

    fetchMock.mockResolvedValue(
      jsonResponse({ status: "not_configured", message: "Install AiZynthFinder in the route worker.", routes: [] }),
    );
    await user.click(screen.getByRole("button", { name: /how could this be made/i }));
    expect(await screen.findByText(/install aizynthfinder/i)).toBeInTheDocument();
  });

  it("shows the route and its feasibility when the search finds one", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse(PROFILE_BODY));
    render(<AnalysisView analysis={savedAnalysis()} />);
    await screen.findByText("C8H5ClN2");

    fetchMock.mockResolvedValue(
      jsonResponse({
        status: "ready",
        message: "",
        routes: [
          {
            route: {
              target: "Clc1ncnc2ccccc12",
              steps: [
                {
                  number: 1,
                  transformation: "Chlorination",
                  product: "Clc1ncnc2ccccc12",
                  reactants: ["O=c1[nH]cnc2ccccc12", "O=P(Cl)(Cl)Cl"],
                  confidence: 0.42,
                },
              ],
              starting_materials: [
                { smiles: "O=c1[nH]cnc2ccccc12", in_stock: true },
                { smiles: "O=P(Cl)(Cl)Cl", in_stock: true },
              ],
              longest_linear_sequence: 1,
              score: 0.95,
              solved: true,
            },
            feasibility: {
              verdict: "makeable",
              steps: 1,
              materials_in_stock: true,
              hazards: [
                { smiles: "O=P(Cl)(Cl)Cl", rule: "phosphoryl_halide", reason: "Reacts violently with water." },
              ],
              confidence: 0.91,
              local_sourcing: "unknown",
              reasons: ["1 step(s), and every starting material is purchasable."],
              caveats: ["A chemist must read the route before anyone runs it."],
            },
          },
        ],
      }),
    );
    await user.click(screen.getByRole("button", { name: /how could this be made/i }));

    expect(await screen.findByText("Chlorination")).toBeInTheDocument();
    expect(screen.getByText(/makeable/i)).toBeInTheDocument();
    expect(screen.getByText(/reacts violently with water/i)).toBeInTheDocument();
    // Sourcing in India is unknown, and the panel has to say so.
    expect(screen.getByText(/sourcing in india/i)).toHaveTextContent(/unknown|not checked/i);
    expect(screen.getByText(/a chemist must read the route/i)).toBeInTheDocument();
  });

  it("does not treat an empty search as proof the molecule cannot be made", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse(PROFILE_BODY));
    render(<AnalysisView analysis={savedAnalysis()} />);
    await screen.findByText("C8H5ClN2");

    fetchMock.mockResolvedValue(
      jsonResponse({
        status: "no_routes_found",
        message: "The search found no route. That does not mean it cannot be made.",
        routes: [],
      }),
    );
    await user.click(screen.getByRole("button", { name: /how could this be made/i }));
    expect(await screen.findByText(/does not mean it cannot be made/i)).toBeInTheDocument();
  });

  it("ignores a slow answer for a molecule that is no longer selected", async () => {
    const user = userEvent.setup();
    const slow = new Promise<Response>((resolve) =>
      setTimeout(() => resolve(jsonResponse({ ...PROFILE_BODY, formula: "STALE" })), 50),
    );
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockReturnValueOnce(slow)
      .mockResolvedValue(jsonResponse({ ...PROFILE_BODY, formula: "C8H7N", smiles: "C#Cc1cccc(N)c1" }));

    render(<AnalysisView analysis={savedAnalysis()} />);
    await user.click(screen.getByRole("button", { name: /3-ethynylaniline/i }));

    expect(await screen.findByText("C8H7N")).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(screen.queryByText("STALE")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("explains a profile failure without losing the molecule list", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ error: "That structure could not be read." }, 422));
    render(<AnalysisView analysis={savedAnalysis()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be read/i);
    expect(screen.getAllByRole("listitem").length).toBeGreaterThan(0);
  });
});
