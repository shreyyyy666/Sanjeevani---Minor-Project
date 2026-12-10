import { PageShell } from "@/components/PageShell";
import { PAGES, SITE, pageMeta } from "@/lib/site";

export const metadata = pageMeta("privacy");

const SECTIONS = [
  {
    title: "What we collect",
    items: [
      "Deadline checker: the type and date of disclosure you choose. Used to answer you, then discarded. Not stored, not logged.",
      "Pilot form: your name, work email, institution, role and optional message. Used only to reply to you.",
      "Analytics, only if you accept: page visits through Google Analytics. Never what you type.",
    ],
  },
  {
    title: "What we never collect",
    items: [
      "The contents of the deadline checker in analytics or logs.",
      "Chemical structures, SMILES or manuscript text in any log, analytics tool or error tracker.",
      "Anything from you for advertising.",
    ],
  },
  {
    title: "Manuscripts (pilot only)",
    items: [
      "Processed on servers in India, by models we run ourselves. Not sent to outside AI services.",
      "Deleted when the analysis finishes, unless your institution asks us in writing to keep them.",
      "Read by a registered patent agent bound by confidentiality, and by nobody else.",
    ],
  },
  {
    title: "Your rights",
    items: [
      "Under India's Digital Personal Data Protection Act, 2023, you can ask what we hold about you, have it corrected, or have it erased.",
      `Write to ${SITE.organisation.email}. We reply within 30 days.`,
      "You can withdraw analytics consent at any time by clearing this site's storage in your browser.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <PageShell
      crumbs={[{ name: PAGES.privacy.label, href: PAGES.privacy.path }]}
      title="Privacy policy"
      lead={<p>Last updated 10 December 2026. Plain language; the legal version is available on request.</p>}
    >
      <div className="grid max-w-[66ch] gap-12">
        {SECTIONS.map((section) => (
          <section key={section.title} className="grid gap-4">
            <h2 className="heading-5">{section.title}</h2>
            <ul className="body-3 grid list-disc gap-2 pl-6">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </PageShell>
  );
}
