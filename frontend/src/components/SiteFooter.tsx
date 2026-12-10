import Link from "next/link";

import { CookieSettingsButton } from "@/components/ConsentBanner";

import { PAGES, SITE, type PageKey } from "@/lib/site";

const GROUPS: { heading: string; links: PageKey[] }[] = [
  { heading: "Product", links: ["workspace", "check", "howItWorks", "pilot"] },
  { heading: "Learn", links: ["caseStudies", "faq"] },
  { heading: "Legal", links: ["privacy", "terms"] },
];

export function SiteFooter() {
  return (
    <footer className="band-teal mt-24 pb-24 md:pb-0">
      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 md:grid-cols-12 md:px-8">
        <div className="grid content-start gap-3 md:col-span-5">
          <p className="heading-5">{SITE.name}</p>
          <p className="body-3 max-w-sm">
            {SITE.responsePromise.deadline}. {SITE.responsePromise.report}.
          </p>
          <p className="caption-2 max-w-sm">A prior art search aid for patent agents and researchers. Not legal advice.</p>
        </div>

        {GROUPS.map((group) => (
          <nav key={group.heading} aria-label={group.heading} className="md:col-span-2">
            <h2 className="title-3 mb-3">{group.heading}</h2>
            <ul className="grid gap-2">
              {group.links.map((key) => (
                <li key={key}>
                  <Link href={PAGES[key].path} className="body-6">
                    {PAGES[key].label}
                  </Link>
                </li>
              ))}
              {group.heading === "Legal" && process.env.NEXT_PUBLIC_GA_ID && (
                <li>
                  <CookieSettingsButton />
                </li>
              )}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mx-auto max-w-6xl border-t border-on-band-teal/25 px-4 py-6 md:px-8">
        <p className="caption-2">© 2026 {SITE.organisation.legalName}. Data stays in India.</p>
      </div>
    </footer>
  );
}
