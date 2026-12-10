import { Scales } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";

import { CursorReveal } from "@/components/CursorReveal";
import { CylinderCarousel } from "@/components/CylinderCarousel";
import { DeadlineChecker } from "@/components/DeadlineChecker";
import { FaqList } from "@/components/FaqList";
import { GraceTimeline } from "@/components/GraceTimeline";
import { JsonLd } from "@/components/JsonLd";
import { MarginNote } from "@/components/PageShell";
import { ReportCard } from "@/components/ReportCard";
import { Reveal } from "@/components/Reveal";
import { StickyMobileCta } from "@/components/StickyMobileCta";
import { TaglineReveal } from "@/components/TaglineReveal";
import { CASES } from "@/lib/cases";
import { FAQS } from "@/lib/faq";
import { faqSchema } from "@/lib/schema";
import { SITE, pageMeta } from "@/lib/site";

export const metadata = pageMeta("home");

const BENEFITS = [
  {
    title: "Keep your foreign rights",
    body: "Filing a provisional before you publish keeps 12 months to file abroad. Publishing first usually ends them on the day the paper appears.",
  },
  {
    title: "Find the patent that already claims it",
    body: "We test generic patent claims, not only exact matches, so a compound covered by a broad claim from years ago still shows up.",
  },
  {
    title: "Know about Section 3(d) before the examiner does",
    body: "If your compound is a new form of a known drug, you learn which evidence the application will need while you can still gather it.",
  },
  {
    title: "Keep your draft private",
    body: "Your manuscript is read on servers in India by models we run ourselves, and it is deleted when the analysis finishes.",
  },
];

const STEPS = [
  {
    title: "Tell us what is public",
    body: "Choose what has been, or will be, disclosed and when. Your filing deadline comes back in seconds.",
  },
  {
    title: "Upload the draft and confirm the structures",
    body: "We read the compounds and routes out of your paper. You check each one; nothing is judged on a structure you haven't confirmed.",
  },
  {
    title: "Get a one page decision",
    body: "File now, file on the process only, or don't file, with the prior art cited and what we couldn't search. Within two working days.",
  },
];

const SECTION = "mx-auto max-w-6xl px-4 py-24 md:px-8";

export default function HomePage() {
  return (
    <>
      {/* Hero: outcome headline, the one action, a proof line, and the product. */}
      <section id="hero" className="mx-auto grid max-w-6xl gap-8 px-4 pb-24 pt-8 md:gap-12 md:px-8 md:pt-16">
        <div className="grid max-w-[680px] gap-4 md:gap-6">
          {/* Line breaks measured in Geist at 60px: 648, 649 and 508px, all under the 680px cap. */}
          <h1 className="heading-4 sm:heading-3 md:heading-2 lg:heading-1">
            Know if your compound
            <br className="hidden md:block" /> is new, and when to file,
            <br className="hidden md:block" /> before you publish
          </h1>
          <p className="body-3 max-w-[680px] md:body-7">
            Upload a draft paper. Sanjeevani checks its compounds and routes against patents and literature, then gives
            you your real filing deadline under Indian law.
          </p>
          <p className="caption-1 flex items-start gap-2">
            <Scales size={20} aria-hidden="true" className="shrink-0 text-teal" />
            Built on Section 31 of the Patents Act, 1970, and the Supreme Court&apos;s 2013 Novartis ruling on Section
            3(d).
          </p>
        </div>

        <div className="grid items-start gap-12 lg:grid-cols-12 lg:gap-8">
          <div className="grid gap-3 lg:col-span-5">
            <DeadlineChecker />
            <p className="caption-2">
              {SITE.responsePromise.deadline}. {SITE.responsePromise.report}.
            </p>
          </div>
          <div className="lg:col-span-7 lg:pl-8">
            <ReportCard />
          </div>
        </div>
      </section>

      {/* Problem to solution */}
      <section aria-labelledby="myth" className="rule-top">
        <Reveal className={`${SECTION} grid gap-10 lg:grid-cols-12`}>
          <div className="grid content-start gap-6 lg:col-span-7">
            <h2 id="myth" className="heading-4 md:heading-3">
              A journal article doesn&apos;t get India&apos;s 12 month grace period
            </h2>
            <p className="body-7 max-w-[62ch]">
              Many researchers believe they can publish and still file within a year. Section 31 of the Patents Act
              covers far less: exhibitions the government has notified, papers read before a learned society, and
              public trial use. A journal article or a preprint is not on that list, and most countries have no grace
              period at all.
            </p>
            <p className="body-7 max-w-[62ch]">
              The window you can rely on is the one a provisional application opens. File it, and you have 12 months
              to complete the application, here and abroad.
            </p>
          </div>
          <aside className="grid content-start gap-4 lg:col-span-4 lg:col-start-9">
            <MarginNote>Patents Act, 1970, Section 31: the exceptions to anticipation by prior publication.</MarginNote>
            <MarginNote>
              Filing a provisional online costs about <span className="tabular-nums">₹1,600</span> for individuals,
              startups and educational institutions. Check the current fee schedule.
            </MarginNote>
          </aside>
          <div className="lg:col-span-10">
            <GraceTimeline />
          </div>
        </Reveal>
      </section>

      {/* Benefits */}
      <section aria-labelledby="benefits" className="band-teal">
        <Reveal className={`${SECTION} grid gap-12`}>
          <h2 id="benefits" className="heading-4 max-w-[680px] md:heading-3">
            What you get from checking before you submit
          </h2>
          <ul className="grid gap-x-12 gap-y-10 md:grid-cols-2">
            {BENEFITS.map((b) => (
              <li key={b.title} className="grid content-start gap-2">
                <h3 className="heading-6">{b.title}</h3>
                <p className="body-3 max-w-[52ch]">{b.body}</p>
              </li>
            ))}
          </ul>
        </Reveal>
      </section>

      {/* Tagline reveal (SKILL.md B11) */}
      {/* On phones the tagline gets the whole screen: its own moment, and the 10% on a long page. */}
      <section aria-label="Our approach" className="band-pink grid min-h-dvh content-center md:min-h-0">
        <div className={`${SECTION} w-full`}>
          <TaglineReveal
            text="File first. Publish second. Keep every option your work has earned."
            lines={["File first. Publish second.", "Keep every option", "your work has earned."]}
          />
        </div>
      </section>

      {/* Show the actual product */}
      <section aria-labelledby="reads">
        <Reveal className={`${SECTION} grid gap-10 lg:grid-cols-12`}>
          <div className="grid content-start gap-4 lg:col-span-4">
            <h2 id="reads" className="heading-4 md:heading-3">
              It reads your methods section the way an examiner would
            </h2>
            <p className="body-3">
              Move your pointer across the draft. Underneath is what the check pulls out: the target structure, the
              route, the disclosure date, and what to look at next.
            </p>
          </div>
          <div className="lg:col-span-8">
            <CursorReveal />
          </div>
        </Reveal>
      </section>

      {/* How it works: three steps */}
      <section aria-labelledby="how" className="band-teal">
        <Reveal className={`${SECTION} grid gap-10 lg:grid-cols-12`}>
          <div className="grid content-start gap-4 lg:col-span-4">
            <h2 id="how" className="heading-4 md:heading-3">
              From draft to decision in three steps
            </h2>
            <Link href="/how-it-works" className="body-2">
              Read how each step works
            </Link>
          </div>
          <ol className="grid gap-10 lg:col-span-7 lg:col-start-6">
            {STEPS.map((step, i) => (
              <li key={step.title} className="grid grid-cols-[3rem_1fr] gap-x-4">
                <span className="heading-3 tabular-nums" aria-hidden="true">
                  {i + 1}
                </span>
                <div className="grid gap-2">
                  <h3 className="heading-6">{step.title}</h3>
                  <p className="body-3">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </Reveal>
      </section>

      {/* Proof */}
      <section aria-labelledby="cases">
        <Reveal className={`${SECTION} grid gap-10`}>
          <div className="grid max-w-[680px] gap-4">
            <h2 id="cases" className="heading-4 md:heading-3">
              What the check finds in four situations
            </h2>
            <p className="body-3">
              One is a Supreme Court ruling. The others are illustrative scenarios, labelled as such, until a pilot
              runs and its institutions agree to share real outcomes.
            </p>
          </div>
          <CylinderCarousel items={CASES} />
          <Link href="/case-studies" className="body-2">
            All case studies
          </Link>
        </Reveal>
      </section>

      {/* FAQ */}
      <section aria-labelledby="faq" className="rule-top">
        <Reveal className={`${SECTION} grid gap-10 lg:grid-cols-12`}>
          <div className="grid content-start gap-4 lg:col-span-4">
            <h2 id="faq" className="heading-4 md:heading-3">
              Questions researchers ask first
            </h2>
            <Link href="/faq" className="body-2">
              See the full answers
            </Link>
          </div>
          <div className="lg:col-span-7 lg:col-start-6">
            <FaqList faqs={FAQS} />
          </div>
        </Reveal>
        <JsonLd data={faqSchema(FAQS)} />
      </section>

      {/* Final CTA, identical to the top, with risk reversal */}
      <section id="final-cta" aria-labelledby="final" className="band-teal">
        <div className={`${SECTION} grid gap-6 lg:grid-cols-12`}>
          <div className="grid gap-4 lg:col-span-7">
            <h2 id="final" className="heading-4 md:heading-3">
              Submitting a paper soon? Check your deadline first.
            </h2>
            <p className="body-7 max-w-[52ch]">
              The deadline check is free and needs no account. Nothing you enter is stored, and a pilot manuscript is
              deleted after each run.
            </p>
          </div>
          <div className="lg:col-span-4 lg:col-start-9 lg:self-center">
            <Link href="/check" className="btn-primary">
              Check my deadline
            </Link>
          </div>
        </div>
      </section>

      <StickyMobileCta />
    </>
  );
}
