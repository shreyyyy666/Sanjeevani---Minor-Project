import type { Metadata } from "next";
import Link from "next/link";

import { PageShell } from "@/components/PageShell";
import { PAGES, pageMeta } from "@/lib/site";

export const metadata: Metadata = {
  ...pageMeta("thankYou"),
  // A thank you page has no value in search results.
  robots: { index: false, follow: true },
};

export default function ThankYouPage() {
  return (
    <PageShell
      crumbs={[{ name: PAGES.thankYou.label, href: PAGES.thankYou.path }]}
      title="Thanks. We have your request."
      lead={<p>Here&apos;s what happens next, and when.</p>}
    >
      <ol className="grid max-w-[62ch] gap-8">
        <li className="grid gap-2">
          <h2 className="heading-5">Within two working days</h2>
          <p className="body-3">Someone from our team replies to the email you gave us to arrange a short call.</p>
        </li>
        <li className="grid gap-2">
          <h2 className="heading-5">On the call</h2>
          <p className="body-3">
            We agree how your office will send drafts, who reviews the reports, and what data is kept. Nothing is
            uploaded until then.
          </p>
        </li>
        <li className="grid gap-2">
          <h2 className="heading-5">Each paper after that</h2>
          <p className="body-3">A full prior art report within two working days of the researcher confirming the structures.</p>
        </li>
      </ol>

      <div className="mt-12 flex flex-wrap items-center gap-6">
        <Link href="/" className="btn-primary">
          Back to the homepage
        </Link>
        <Link href="/faq" className="body-2">
          Read the FAQ while you wait
        </Link>
      </div>
    </PageShell>
  );
}
