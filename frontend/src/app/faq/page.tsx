import Link from "next/link";

import { FaqList } from "@/components/FaqList";
import { JsonLd } from "@/components/JsonLd";
import { MarginNote, PageShell } from "@/components/PageShell";
import { FAQS } from "@/lib/faq";
import { faqSchema } from "@/lib/schema";
import { PAGES, pageMeta } from "@/lib/site";

export const metadata = pageMeta("faq");

export default function FaqPage() {
  return (
    <PageShell
      crumbs={[{ name: PAGES.faq.label, href: PAGES.faq.path }]}
      title="Patent timing questions, answered"
      lead={<p>The five things researchers ask before they trust us with a draft.</p>}
    >
      <div className="grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <FaqList faqs={FAQS} />
        </div>
        <aside className="grid content-start gap-3 lg:col-span-3 lg:col-start-10">
          <MarginNote>Something else? Ask us when you join the pilot.</MarginNote>
          <Link href="/pilot" className="body-2">
            Join the pilot
          </Link>
        </aside>
      </div>
      <JsonLd data={faqSchema(FAQS)} />
    </PageShell>
  );
}
