"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { AnalysisView } from "@/components/workspace/AnalysisView";
import { readAnalysis, type SavedAnalysis } from "@/lib/analysis";
import { PAGES } from "@/lib/site";

type Load = { state: "loading" } | { state: "missing" } | { state: "ready"; analysis: SavedAnalysis };

/**
 * Loads one analysis out of this browser's storage.
 */
export function AnalysisWorkspace() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const [load, setLoad] = useState<Load>({ state: "loading" });

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const found = readAnalysis(id);
      setLoad(found ? { state: "ready", analysis: found } : { state: "missing" });
    });
    return () => cancelAnimationFrame(rafId);
  }, [id]);

  return (
    <div className="pb-20">
      <div className="page-hero-mist pt-28 pb-10 md:pt-32">
        <div className="ovs-wrap">
          <Breadcrumbs
            items={[
              { name: "Home", href: "/" },
              { name: PAGES.workspace.label, href: PAGES.workspace.path },
              { name: load.state === "ready" ? load.analysis.title : "Analysis", href: `/workspace/${id}` },
            ]}
          />

          {load.state === "loading" && (
            <div aria-hidden="true" className="grid gap-4 pt-8">
              <div className="skeleton h-10 w-80" />
              <div className="skeleton h-6 w-64" />
            </div>
          )}

          {load.state === "missing" && (
            <div className="grid justify-items-start gap-4 pb-8 pt-10">
              <h1 className="heading-3">That analysis is not in this browser</h1>
              <p className="body-7 max-w-[52ch] text-ink2">
                Analyses are stored on the machine that made them, so a link does not carry one between browsers or
                devices. It may also have been deleted, or the site data cleared.
              </p>
              <Link href="/workspace/new" className="btn-primary">
                Start an analysis
              </Link>
            </div>
          )}

          {load.state === "ready" && (
            <header className="grid max-w-[740px] gap-3 pt-8">
              <h1 className="heading-3">{load.analysis.title}</h1>
              <p className="caption-2 tabular-nums">
                {load.analysis.detection.molecules.length} molecules found
                {load.analysis.detection.truncated && ", from the first part of the text"}
              </p>
            </header>
          )}
        </div>
      </div>

      {load.state === "ready" && (
        <div className="ovs-wrap pt-8">
          <AnalysisView analysis={load.analysis} />
        </div>
      )}
    </div>
  );
}
