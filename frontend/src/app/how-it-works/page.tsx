import Link from "next/link";

import { MarginNote, PageShell } from "@/components/PageShell";
import { Reveal } from "@/components/Reveal";
import { PAGES, pageMeta } from "@/lib/site";

export const metadata = pageMeta("howItWorks");

const STEPS = [
  {
    title: "1. We work out your deadline before anything else",
    body: [
      "You tell us what has been made public, or is about to be, and when. We apply Section 31 as it is written, not as it is usually remembered.",
      "If novelty in the compound is already gone, the rest of the report changes direction: it looks for what can still be protected, usually the synthetic route.",
    ],
    note: "This step is free and needs no account.",
  },
  {
    title: "2. You confirm every structure we read",
    body: [
      "We extract compounds and reaction steps from your draft: structures you've written out, systematic names, and labelled compounds in the experimental section.",
      "A structure read wrongly gives a confidently wrong answer, so nothing goes to search until you've checked it. You can correct or redraw any of them.",
    ],
    note: "Structures you supply as SMILES or InChI arrive filled in, ready for you to confirm.",
  },
  {
    title: "3. We search prior art by structure, not by keyword",
    body: [
      "Each confirmed compound is normalised (salts stripped, tautomers resolved) and compared three ways: identical compound, same core scaffold, and close analogues.",
      "Pharmaceutical patents often claim whole families of compounds. We read the claim language and test whether your compound falls inside it, quoting the claim when it does.",
    ],
    note: "Only prior art published before your priority date counts.",
  },
  {
    title: "4. We screen for Section 3(d)",
    body: [
      "If your compound is a new salt, polymorph, ester, isomer or particle size of a known drug, Indian law needs evidence of better therapeutic efficacy.",
      "We flag it, and flag when your draft relies on properties the courts have said aren't enough, such as bioavailability or stability alone.",
    ],
    note: "Novartis v. Union of India, 2013.",
  },
  {
    title: "5. You get one page, decision first",
    body: [
      "File a provisional now; file on the process only; talk to an agent urgently; or this probably can't be patented, and here is what is still open.",
      "Every report cites the prior art it relied on, lists what we could not search, and goes to a registered patent agent before you act on it.",
    ],
    note: "Full report within two working days of confirming structures.",
  },
];

export default function HowItWorksPage() {
  return (
    <PageShell
      crumbs={[{ name: PAGES.howItWorks.label, href: PAGES.howItWorks.path }]}
      title="How Sanjeevani checks a manuscript"
      lead={<p>The order matters. We find your deadline first, because it decides what the search is for.</p>}
    >
      <ol className="grid gap-12">
        {STEPS.map((step) => (
          <li key={step.title} className="rule-top pt-10">
            <Reveal className="grid gap-6 lg:grid-cols-12">
              <div className="grid gap-4 lg:col-span-7">
                <h2 className="heading-5 md:heading-4">{step.title}</h2>
                {step.body.map((p) => (
                  <p key={p.slice(0, 24)} className="body-3 max-w-[62ch] text-ink2">
                    {p}
                  </p>
                ))}
              </div>
              <aside className="lg:col-span-4 lg:col-start-9">
                <MarginNote>{step.note}</MarginNote>
              </aside>
            </Reveal>
          </li>
        ))}
      </ol>

      <section aria-labelledby="not-searched" className="card mt-16 grid gap-4 lg:grid-cols-12">
        <div className="grid gap-4 lg:col-span-8">
          <h2 id="not-searched" className="heading-5 md:heading-4">
            What we don&apos;t search, and say so every time
          </h2>
          <p className="body-3 max-w-[62ch] text-ink2">
            Paid chemistry databases (CAS, Reaxys), most Indian theses and conference abstracts, journals not in English,
            and work in other labs that hasn&apos;t been published. A search that found nothing is not proof that
            nothing exists, and the report never treats it as one.
          </p>
          <p className="mt-2">
            <Link href="/check" className="btn-primary">
              Check my deadline
            </Link>
          </p>
        </div>
      </section>
    </PageShell>
  );
}
