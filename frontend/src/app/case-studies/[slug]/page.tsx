import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CaseCard } from "@/components/CylinderCarousel";
import { MarginNote, PageShell } from "@/components/PageShell";
import { CASES, getCase } from "@/lib/cases";
import { PAGES, SITE } from "@/lib/site";

// Unknown slugs fall through to notFound() below. (`dynamicParams` isn't
// allowed with cacheComponents.)
export function generateStaticParams() {
  return CASES.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/case-studies/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const item = getCase(slug);
  if (!item) return {};
  const title = `${item.shortTitle}: case study | ${SITE.name}`;
  const description = `${item.situation.slice(0, 150).replace(/\s+\S*$/, "")}…`;
  return {
    title,
    description,
    alternates: { canonical: `/case-studies/${item.slug}` },
    openGraph: {
      title,
      description,
      url: `/case-studies/${item.slug}`,
      type: "article",
      images: [{ url: "/opengraph-image", width: 1200, height: 630 }],
    },
  };
}

export default async function CaseStudyPage({ params }: PageProps<"/case-studies/[slug]">) {
  const { slug } = await params;
  const item = getCase(slug);
  if (!item) notFound();

  const others = CASES.filter((c) => c.slug !== item.slug).slice(0, 2);

  return (
    <PageShell
      crumbs={[
        { name: PAGES.caseStudies.label, href: PAGES.caseStudies.path },
        { name: item.shortTitle, href: `/case-studies/${item.slug}` },
      ]}
      title={item.title}
      lead={<p>{item.label}</p>}
    >
      <article className="grid gap-12 lg:grid-cols-12">
        <div className="grid content-start gap-10 lg:col-span-7">
          <section className="grid gap-3">
            <h2 className="heading-5">The situation</h2>
            <p className="body-3 max-w-[62ch]">{item.situation}</p>
          </section>
          <section className="grid gap-3">
            <h2 className="heading-5">What the check finds</h2>
            <p className="body-3 max-w-[62ch]">{item.finding}</p>
          </section>
          <section className="grid gap-3">
            <h2 className="heading-5">What to do</h2>
            <p className="body-3 max-w-[62ch]">{item.action}</p>
          </section>
          <p>
            <Link href="/check" className="btn-primary">
              Check my deadline
            </Link>
          </p>
        </div>

        <aside className="grid content-start gap-2 lg:col-span-4 lg:col-start-9">
          <p className="heading-2 tabular-nums text-teal">{item.figure.value}</p>
          <p className="body-3">{item.figure.caption}</p>
          {item.source && <MarginNote>Source: {item.source}</MarginNote>}
        </aside>
      </article>

      <section aria-labelledby="more" className="rule-top mt-20 grid gap-6 pt-10">
        <h2 id="more" className="heading-5">
          Other case studies
        </h2>
        <ul className="grid gap-6 md:grid-cols-2">
          {others.map((c) => (
            <li key={c.slug}>
              <CaseCard item={c} />
            </li>
          ))}
        </ul>
      </section>
    </PageShell>
  );
}
