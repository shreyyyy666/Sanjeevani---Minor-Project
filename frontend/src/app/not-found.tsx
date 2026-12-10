import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page not found | Sanjeevani",
  description: "This page doesn't exist. Check your filing deadline or go back to the homepage.",
  robots: { index: false, follow: true },
};

/** Left aligned like the rest of the site; one sentence and two ways out. */
export default function NotFound() {
  return (
    <div className="mx-auto grid min-h-[70dvh] max-w-6xl content-center gap-6 px-4 py-24 md:px-8">
      <p className="heading-1 tabular-nums text-pink-deep">404</p>
      <h1 className="heading-4 max-w-[680px] md:heading-3">
        This page was never published.
        <br /> Unlike your paper, that&apos;s fine.
      </h1>
      <p className="body-7">The link may be old, or the address mistyped.</p>
      <div className="flex flex-wrap items-center gap-6">
        <Link href="/" className="btn-primary">
          Go to the homepage
        </Link>
        <Link href="/check" className="body-2">
          Check my deadline
        </Link>
      </div>
    </div>
  );
}
