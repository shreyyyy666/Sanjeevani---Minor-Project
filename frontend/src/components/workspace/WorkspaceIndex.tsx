"use client";

import { Trash } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { deleteAnalysis, listAnalyses, type SavedAnalysis } from "@/lib/analysis";

const DATE = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Every analysis saved in this browser. */
export function WorkspaceIndex() {
  const [analyses, setAnalyses] = useState<SavedAnalysis[]>([]);
  const [pendingDelete, setPendingDelete] = useState<SavedAnalysis | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => setAnalyses(listAnalyses()));
    return () => cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pendingDelete && !dialog.open) dialog.showModal?.();
    if (!pendingDelete && dialog.open) dialog.close?.();
  }, [pendingDelete]);

  function confirmDelete() {
    if (!pendingDelete) return;
    deleteAnalysis(pendingDelete.id);
    setAnalyses(listAnalyses());
    setPendingDelete(null);
  }

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="caption-2">
          Analyses are stored in this browser, not on our servers. Clearing site data removes them.
        </p>
        {analyses.length > 0 && (
          <Link href="/workspace/new" className="btn-primary">
            Start an analysis
          </Link>
        )}
      </div>

      {analyses.length === 0 ? (
        <div className="card grid justify-items-start gap-4">
          <h2 className="heading-5">Nothing here yet</h2>
          <p className="body-3 max-w-[52ch] text-ink2">
            Paste a methods section or an abstract and Sanjeevani will pull out the molecules, profile each one, and
            look at how it could be made.
          </p>
          <Link href="/workspace/new" className="btn-primary">
            Start an analysis
          </Link>
        </div>
      ) : (
        <ul aria-label="Saved analyses" className="grid gap-4">
          {analyses.map((analysis) => (
            <li key={analysis.id} className="card flex flex-wrap items-start justify-between gap-4">
              <div className="grid gap-1">
                <h2 className="heading-6">
                  <Link href={`/workspace/${analysis.id}`} className="text-ink hover:text-accent-ink">
                    {analysis.title}
                  </Link>
                </h2>
                <p className="caption-2 tabular-nums">
                  {analysis.detection.molecules.length} molecules
                  {analysis.detection.unresolvedLabels.length > 0 &&
                    `, ${analysis.detection.unresolvedLabels.length} labels without a structure`}
                  {" · "}
                  {DATE.format(new Date(analysis.createdAt))}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingDelete(analysis)}
                className="ovs-btn ovs-btn-line h-10 px-4 text-sm hover:border-danger"
              >
                <Trash size={16} aria-hidden="true" />
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}

      <dialog
        ref={dialogRef}
        aria-label="Delete this analysis"
        onClose={() => setPendingDelete(null)}
        className="card m-auto max-w-md bg-card text-ink shadow-2xl backdrop:bg-black/50"
      >
        {pendingDelete && (
          <div className="grid gap-4">
            <h2 className="heading-6">Delete this analysis</h2>
            <p className="body-3 text-ink2">
              {pendingDelete.title} and the text you pasted will be removed from this browser. This cannot be undone.
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={confirmDelete} className="btn-primary">
                Delete it
              </button>
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="ovs-btn ovs-btn-line h-10 px-4 text-sm"
              >
                Keep it
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
