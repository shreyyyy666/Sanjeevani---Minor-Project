import { Suspense } from "react";

import { MarginNote, PageShell } from "@/components/PageShell";
import { PilotForm } from "@/components/PilotForm";
import { PAGES, SITE, pageMeta } from "@/lib/site";

export const metadata = pageMeta("pilot");

/** Reads ?error= from a failed form post. Runtime data, so it streams in. */
async function FormWithServerError({ searchParams }: { searchParams: PageProps<"/pilot">["searchParams"] }) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : undefined;
  return <PilotForm error={error} />;
}

export default function PilotPage({ searchParams }: PageProps<"/pilot">) {
  return (
    <PageShell
      crumbs={[{ name: PAGES.pilot.label, href: PAGES.pilot.path }]}
      title="Join the technology transfer office pilot"
      lead={
        <p>
          We&apos;re looking for a small number of Indian institutions to run the check on real papers before
          submission. Every report will be reviewed by a registered patent agent before it reaches you.
        </p>
      }
    >
      <div className="grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Suspense fallback={<PilotForm />}>
            <FormWithServerError searchParams={searchParams} />
          </Suspense>
        </div>
        <aside className="grid content-start gap-6 lg:col-span-4 lg:col-start-9">
          <h2 className="heading-5">What the pilot includes</h2>
          <ul className="body-3 grid gap-3">
            <li>Prior art reports on up to ten draft papers</li>
            <li>{SITE.responsePromise.report}</li>
            <li>Agent review of every report</li>
            <li>Your manuscripts deleted after each run</li>
          </ul>
          <MarginNote>We reply within two working days.</MarginNote>
        </aside>
      </div>
    </PageShell>
  );
}
