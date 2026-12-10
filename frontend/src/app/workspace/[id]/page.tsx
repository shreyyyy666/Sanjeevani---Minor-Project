import type { Metadata } from "next";
import { Suspense } from "react";

import { AnalysisWorkspace } from "@/components/workspace/AnalysisWorkspace";
import { PAGES } from "@/lib/site";

// Analyses live in the visitor's browser, so this page has nothing to
// prerender and nothing worth indexing.
export const metadata: Metadata = {
  title: PAGES.workspaceAnalysis.title,
  description: PAGES.workspaceAnalysis.description,
  robots: { index: false, follow: false },
};

/** The shell that prerenders while the analysis is read from the browser. */
function Shell() {
  return (
    <div className="mx-auto grid max-w-6xl gap-4 px-4 pt-10 md:px-8" aria-hidden="true">
      <div className="skeleton h-10 w-80" />
      <div className="skeleton h-6 w-64" />
    </div>
  );
}

export default function AnalysisPage() {
  return (
    <Suspense fallback={<Shell />}>
      <AnalysisWorkspace />
    </Suspense>
  );
}
