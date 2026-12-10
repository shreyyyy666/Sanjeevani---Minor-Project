import Link from "next/link";

import { PageShell } from "@/components/PageShell";
import { WorkspaceIndex } from "@/components/workspace/WorkspaceIndex";
import { PAGES, pageMeta } from "@/lib/site";

export const metadata = pageMeta("workspace");

export default function WorkspacePage() {
  return (
    <PageShell
      crumbs={[{ name: PAGES.workspace.label, href: PAGES.workspace.path }]}
      title="Your analyses"
      lead={
        <p>
          Paste a methods section and Sanjeevani reads out the molecules, profiles each one, and looks at how it
          could be made. <Link href="/workspace/new">Start a new analysis</Link>.
        </p>
      }
    >
      <WorkspaceIndex />
    </PageShell>
  );
}
