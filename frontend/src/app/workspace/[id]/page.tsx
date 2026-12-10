import type { Metadata } from "next";
import { Suspense } from "react";

import { AnalysisWorkspace } from "@/components/workspace/AnalysisWorkspace";
import { PAGES } from "@/lib/site";

export const metadata: Metadata = {
  title: PAGES.workspaceAnalysis.title,
  description: PAGES.workspaceAnalysis.description,
  robots: { index: false, follow: false },
};

function Shell() {
  return (
    <div className="ovs-wrap grid gap-4 pt-28 md:pt-32" aria-hidden="true">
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
