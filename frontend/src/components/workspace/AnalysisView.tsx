"use client";

import { useEffect, useState } from "react";

import { MoleculePanel } from "@/components/workspace/MoleculePanel";
import { RoutePanel } from "@/components/workspace/RoutePanel";
import {
  parseProfile,
  saveAnalysis,
  type DetectedMolecule,
  type MoleculeProfile,
  type SavedAnalysis,
} from "@/lib/analysis";

const PROFILE_ERROR = "We could not profile that structure. Try another molecule, or try again in a minute.";

interface ProfileState {
  inchikey: string;
  profile: MoleculeProfile | null;
  error: string | null;
}

/**
 * One analysis: detected molecules on the left, selected molecule's RDKit
 * profile in the middle, and on-demand retrosynthesis routes below.
 */
export function AnalysisView({ analysis }: { analysis: SavedAnalysis }) {
  const molecules = analysis.detection.molecules;
  const [selected, setSelected] = useState<DetectedMolecule | null>(
    molecules.find((m) => m.inchikey === analysis.selectedInchikey) ?? molecules[0] ?? null,
  );
  const [result, setResult] = useState<ProfileState | null>(null);

  const current = selected && result?.inchikey === selected.inchikey ? result : null;
  const loading = selected !== null && current === null;

  useEffect(() => {
    const molecule = selected;
    if (!molecule) return;

    const controller = new AbortController();
    async function run() {
      try {
        const response = await fetch("/api/analysis/profile", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ smiles: molecule!.smiles }),
          signal: controller.signal,
        });
        const body = await response.json().catch(() => ({}));
        if (controller.signal.aborted) return;
        setResult({
          inchikey: molecule!.inchikey,
          profile: response.ok ? parseProfile(body) : null,
          error: response.ok ? null : typeof body.error === "string" ? body.error : PROFILE_ERROR,
        });
      } catch {
        if (controller.signal.aborted) return;
        setResult({ inchikey: molecule!.inchikey, profile: null, error: PROFILE_ERROR });
      }
    }

    void run();
    return () => controller.abort();
  }, [selected]);

  function choose(molecule: DetectedMolecule) {
    setSelected(molecule);
    saveAnalysis({ ...analysis, selectedInchikey: molecule.inchikey });
  }

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <section aria-labelledby="found" className="grid content-start gap-4 lg:col-span-4">
        <h2 id="found" className="heading-6">
          Molecules found
        </h2>
        <ul aria-label="Molecules found" className="grid gap-2">
          {molecules.map((molecule) => {
            const isSelected = selected?.inchikey === molecule.inchikey;
            return (
              <li key={molecule.inchikey}>
                <button
                  type="button"
                  onClick={() => choose(molecule)}
                  aria-current={isSelected ? "true" : undefined}
                  className={`grid w-full gap-1 rounded-2xl border px-4 py-3 text-left transition-colors duration-300 ease-base ${
                    isSelected ? "border-accent-ink bg-card" : "border-line bg-sunk/60 hover:border-accent-ink"
                  }`}
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="body-1">{molecule.name}</span>
                    {molecule.label && (
                      <span className="caption-3 rounded-full bg-soft px-2.5 py-0.5 text-[#10150d]">
                        {molecule.label}
                      </span>
                    )}
                  </span>
                  <span className="caption-2 tabular-nums">
                    {molecule.formula || molecule.smiles} · mentioned {molecule.mentions}×
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {analysis.detection.unresolvedLabels.length > 0 && (
          <section aria-label="Needs a structure" className="grid gap-2 rounded-2xl border border-line bg-card p-4">
            <h3 className="title-3">Needs a structure from you</h3>
            <p className="caption-2">
              These labels appear in the text, but their structures are only in the figures. Draw or paste each one to
              include it.
            </p>
            <ul className="flex flex-wrap gap-2">
              {analysis.detection.unresolvedLabels.map((label) => (
                <li key={label} className="caption-3 rounded-full bg-sunk px-2.5 py-1 tabular-nums">
                  {label}
                </li>
              ))}
            </ul>
          </section>
        )}

        {!analysis.detection.nameResolution && (
          <p className="alert body-6">
            Name lookup was unavailable for this analysis, so only structures written out in the text were found.
          </p>
        )}
      </section>

      <div className="grid content-start gap-8 lg:col-span-8">
        <MoleculePanel
          molecule={selected}
          profile={current?.profile ?? null}
          loading={loading}
          error={current?.error ?? null}
        />
        {selected && <RoutePanel molecule={selected} />}
      </div>
    </div>
  );
}
