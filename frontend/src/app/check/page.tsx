import Link from "next/link";

import { DeadlineChecker } from "@/components/DeadlineChecker";
import { MarginNote, PageShell } from "@/components/PageShell";
import { PAGES, SITE, pageMeta } from "@/lib/site";

export const metadata = pageMeta("check");

export default function CheckPage() {
  return (
    <PageShell
      crumbs={[{ name: PAGES.check.label, href: PAGES.check.path }]}
      title="Check your patent filing deadline"
      lead={<p>{SITE.responsePromise.deadline}. Nothing you enter is stored.</p>}
    >
      <div className="grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <DeadlineChecker />
        </div>
        <aside className="grid content-start gap-6 lg:col-span-4 lg:col-start-9">
          <MarginNote>
            Not sure which option fits? A journal article, preprint, poster or thesis all count as publication. A paper
            read before a learned society is narrower than it sounds, so ask an agent before you rely on it.
          </MarginNote>
          <MarginNote>
            Want to know if the compound itself is new? That needs your draft. <Link href="/pilot">Join the pilot</Link>{" "}
            and get a full prior art report within two working days.
          </MarginNote>
        </aside>
      </div>
    </PageShell>
  );
}
