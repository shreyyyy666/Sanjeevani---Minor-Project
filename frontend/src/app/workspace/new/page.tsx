import { MarginNote, PageShell } from "@/components/PageShell";
import { NewAnalysisForm } from "@/components/workspace/NewAnalysisForm";
import { PAGES, pageMeta } from "@/lib/site";

export const metadata = pageMeta("workspaceNew");

export default function NewAnalysisPage() {
  return (
    <PageShell
      crumbs={[
        { name: PAGES.workspace.label, href: PAGES.workspace.path },
        { name: PAGES.workspaceNew.label, href: PAGES.workspaceNew.path },
      ]}
      title="Read a piece of text"
      lead={<p>Compound names are converted to structures on our own servers. Nothing is sent to an outside service.</p>}
    >
      <div className="grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <NewAnalysisForm />
        </div>
        <aside className="grid content-start gap-6 lg:col-span-4 lg:col-start-9">
          <h2 className="heading-6">What it reads</h2>
          <ul className="body-3 grid gap-3">
            <li>Systematic names, such as 4-chloroquinazoline, converted by OPSIN.</li>
            <li>Structures written out as SMILES or InChI.</li>
            <li>Compound labels, such as 3a, linked to the name beside them.</li>
          </ul>
          <MarginNote>
            Trade names and structures drawn only in figures are missed. Labels with no structure are listed so
            you can add them.
          </MarginNote>
        </aside>
      </div>
    </PageShell>
  );
}
