import Link from "next/link";

import { PageShell } from "@/components/PageShell";
import { PAGES, SITE, pageMeta } from "@/lib/site";

export const metadata = pageMeta("terms");

const SECTIONS = [
  {
    title: "What Sanjeevani is",
    body: "A search aid that finds prior art and works out filing dates. It is not a law firm and does not give legal advice. A registered patent agent must review any report before you rely on it, file anything, or decide not to.",
  },
  {
    title: "What we don't promise",
    body: "That a patent will be granted, that a search is complete, or that a date we show is correct for your facts. Every report lists what was not searched. Absence of a result is not proof of novelty.",
  },
  {
    title: "Your material",
    body: "You keep all rights in what you upload. We use it only to produce your report, and delete it when the analysis finishes unless your institution asks us in writing to keep it.",
  },
  {
    title: "Fair use of the service",
    body: "Don't upload work you aren't entitled to share, don't try to access other users' reports, and don't overload the service. We may limit requests to keep it available for everyone.",
  },
  {
    title: "Changes",
    body: `We'll post any change to these terms here, with the date. Questions go to ${SITE.organisation.email}.`,
  },
];

export default function TermsPage() {
  return (
    <PageShell
      crumbs={[{ name: PAGES.terms.label, href: PAGES.terms.path }]}
      title="Terms of use"
      lead={
        <p>
          Last updated 10 December 2026. These need review by a lawyer before launch. See also our{" "}
          <Link href="/privacy">privacy policy</Link>.
        </p>
      }
    >
      <div className="grid max-w-[66ch] gap-10">
        {SECTIONS.map((section) => (
          <section key={section.title} className="grid gap-3">
            <h2 className="heading-5">{section.title}</h2>
            <p className="body-3">{section.body}</p>
          </section>
        ))}
      </div>
    </PageShell>
  );
}
