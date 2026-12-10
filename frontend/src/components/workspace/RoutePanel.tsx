"use client";

import { Warning } from "@phosphor-icons/react";
import { useState } from "react";

import { parseRoutes, type DetectedMolecule, type Feasibility, type RouteResult, type SynthesisRoute } from "@/lib/analysis";

const VERDICTS: Record<Feasibility["verdict"], { label: string; strong: boolean }> = {
  already_available: { label: "Already available to buy", strong: false },
  makeable: { label: "Makeable", strong: false },
  difficult: { label: "Difficult", strong: true },
  incomplete: { label: "Route incomplete", strong: true },
};

const GENERIC_ERROR = "The route search could not be reached. Try again in a minute.";

/**
 * How the molecule could be made.
 *
 * The search runs only when asked: it is a tree search on a worker, not a
 * lookup. An empty result is shown as an empty result, never as proof that
 * a molecule cannot be made.
 */
export function RoutePanel({ molecule }: { molecule: DetectedMolecule }) {
  const [result, setResult] = useState<RouteResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/analysis/routes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ smiles: molecule.smiles }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(typeof body.error === "string" ? body.error : GENERIC_ERROR);
        return;
      }
      setResult(parseRoutes(body));
    } catch {
      setError(GENERIC_ERROR);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="route" className="card grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 id="route" className="heading-6">
          Making it
        </h2>
        <button
          type="button"
          onClick={search}
          disabled={busy}
          aria-busy={busy}
          className="button-sm rounded-lg border border-rule px-3 py-2 text-teal transition-colors duration-300 ease-base hover:border-teal disabled:cursor-progress"
        >
          {busy ? "Searching for a route…" : "How could this be made?"}
        </button>
      </div>

      {!result && !busy && !error && (
        <p className="body-3">
          Searching asks a retrosynthesis engine for routes back to purchasable starting materials, then judges
          each one on length, availability and handling.
        </p>
      )}

      {busy && (
        <div aria-hidden="true" className="grid gap-3">
          <div className="skeleton h-8 w-40" />
          <div className="skeleton h-6 w-full" />
          <div className="skeleton h-6 w-3/4" />
        </div>
      )}

      {error && (
        <p role="alert" className="alert body-3">
          {error}
        </p>
      )}

      {result && result.status !== "ready" && (
        <p className="alert body-3">{result.message}</p>
      )}

      {result?.status === "ready" &&
        result.routes.map((entry, index) => (
          <RouteCard key={index} route={entry.route} feasibility={entry.feasibility} />
        ))}
    </section>
  );
}

function RouteCard({ route, feasibility }: { route: SynthesisRoute; feasibility: Feasibility }) {
  const verdict = VERDICTS[feasibility.verdict];

  return (
    <article className="grid gap-4 rounded-xl border border-rule p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span
          className={
            verdict.strong
              ? "button-sm rounded-md bg-pink px-2 py-1 text-on-pink"
              : "button-sm rounded-md border border-teal px-2 py-1 text-teal"
          }
        >
          {verdict.label}
        </span>
        <p className="caption-1 tabular-nums">
          {feasibility.steps} step{feasibility.steps === 1 ? "" : "s"} ·{" "}
          {feasibility.materialsInStock ? "all starting materials purchasable" : "some materials unavailable"} ·
          confidence {feasibility.confidence.toFixed(2)}
        </p>
      </div>

      <ol className="grid gap-3">
        {route.steps.map((step) => (
          <li key={step.number} className="grid grid-cols-[2rem_1fr] gap-x-3">
            <span className="body-1 tabular-nums text-teal" aria-hidden="true">
              {step.number}
            </span>
            <div className="grid gap-1">
              <p className="body-1">{step.transformation}</p>
              <p className="caption-2 break-all font-mono">
                {step.reactants.join(" + ")} → {step.product}
              </p>
            </div>
          </li>
        ))}
      </ol>

      {feasibility.hazards.length > 0 && (
        <div className="grid gap-2 rounded-lg bg-cream-sunk p-3">
          <h3 className="title-4 flex items-center gap-2">
            <Warning size={16} aria-hidden="true" />
            Handle with care
          </h3>
          <ul className="grid gap-2">
            {feasibility.hazards.map((hazard, index) => (
              <li key={`${hazard.rule}-${index}`} className="caption-2">
                <span className="font-mono">{hazard.smiles}</span>: {hazard.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="caption-2">
        Sourcing in India is <span className="title-4">not checked</span> ({feasibility.localSourcing}): we hold
        no supplier data yet, so price and availability here are an open question.
      </p>

      <ul className="caption-2 grid gap-1">
        {feasibility.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>

      <ul className="caption-2 rule-top grid gap-1 pt-3">
        {feasibility.caveats.map((caveat) => (
          <li key={caveat}>{caveat}</li>
        ))}
      </ul>
    </article>
  );
}
