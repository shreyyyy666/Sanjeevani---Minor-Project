import { CylinderCarousel } from "@/components/CylinderCarousel";
import { PageShell } from "@/components/PageShell";
import { CASES } from "@/lib/cases";
import { PAGES, pageMeta } from "@/lib/site";

export const metadata = pageMeta("caseStudies");

export default function CaseStudiesPage() {
  return (
    <PageShell
      crumbs={[{ name: PAGES.caseStudies.label, href: PAGES.caseStudies.path }]}
      title="Case studies: what the check finds"
      lead={
        <p>
          One public court ruling and three illustrative scenarios. We&apos;ll replace the scenarios with real outcomes
          from pilot institutions once they agree to share them. We won&apos;t invent customers.
        </p>
      }
    >
      <CylinderCarousel items={CASES} />
    </PageShell>
  );
}
