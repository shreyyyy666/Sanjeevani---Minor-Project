"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { newAnalysisId, parseDetection, saveAnalysis, titleFor } from "@/lib/analysis";

const GENERIC_ERROR = "We could not read that text. Try again in a minute; what you pasted is still here.";

const SAMPLE_METHODS =
  "4-chloroquinazoline (3a). To a stirred solution of quinazolin-4(3H)-one in POCl3 was added N,N-dimethylaniline at room temperature to give 3a (86%). A solution of 3a and 3-ethynylaniline in isopropanol was heated at reflux to afford 7b (78%).";

/**
 * Start an analysis: paste text, detect structures via /api/analysis/detect,
 * and store the resulting workspace session in this browser only.
 */
export function NewAnalysisForm() {
  const id = useId();
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!text.trim()) {
      setError("Paste some text first: a methods section, an abstract, or a list of compounds.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/analysis/detect", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(typeof body.error === "string" ? body.error : GENERIC_ERROR);
        return;
      }

      const detection = parseDetection(body);
      if (detection.molecules.length === 0) {
        setError(
          "No molecules were recognised in that text. Names are read as systematic nomenclature, " +
            "so trade names and structures drawn only in figures are missed. You can paste a SMILES string instead.",
        );
        return;
      }

      const analysisId = newAnalysisId();
      saveAnalysis({
        id: analysisId,
        title: titleFor(
          text,
          detection.molecules.map((m) => m.name),
        ),
        createdAt: new Date().toISOString(),
        text,
        detection,
        selectedInchikey: detection.molecules[0]?.inchikey ?? null,
      });
      router.push(`/workspace/${analysisId}`);
    } catch {
      setError(GENERIC_ERROR);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="card grid gap-5">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={`${id}-text`} className="title-3">
            Paste the text to read
          </label>
          <button
            type="button"
            onClick={() => setText(SAMPLE_METHODS)}
            className="ovs-btn ovs-btn-line h-9 px-3 text-xs"
          >
            Load sample methods excerpt
          </button>
        </div>
        <p id={`${id}-hint`} className="caption-2">
          A methods section works best. The text is read once and deleted when the analysis finishes; the result is kept
          in this browser.
        </p>
        <textarea
          id={`${id}-text`}
          aria-describedby={`${id}-hint`}
          rows={12}
          maxLength={200_000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="field body-3 font-mono"
          placeholder="To a stirred solution of 4-chloroquinazoline (3a) in isopropanol was added 3-ethynylaniline…"
        />
      </div>

      {error && (
        <p role="alert" className="alert body-3">
          {error}
        </p>
      )}

      <button type="submit" className="btn-primary justify-self-start" disabled={busy} aria-busy={busy}>
        {busy ? "Reading the text…" : "Find the molecules"}
      </button>

      {busy && (
        <div data-testid="detect-skeleton" aria-hidden="true" className="rule-top grid gap-3 pt-4">
          <div className="skeleton h-6 w-48" />
          <div className="skeleton h-6 w-64" />
          <div className="skeleton h-6 w-40" />
        </div>
      )}
    </form>
  );
}
