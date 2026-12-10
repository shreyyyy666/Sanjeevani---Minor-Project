/**
 * Case studies.
 *
 * There are no pilot customers yet, so there are no customer stories. One
 * case is a real, public Supreme Court ruling. The rest are illustrative
 * scenarios and say so on the page. Replace them with real pilot outcomes,
 * with permission, in Phase 4. Never invent a named customer or a number.
 */
export interface CaseStudy {
  slug: string;
  kind: "public" | "illustrative";
  /** Short name for the page title and breadcrumb. */
  shortTitle: string;
  /** Shown on the card. Illustrative cases must say so. */
  label: string;
  title: string;
  situation: string;
  finding: string;
  action: string;
  /** The single number worth reading on the card. */
  figure: { value: string; caption: string };
  /** Citation, required for public cases. */
  source?: string;
}

export const CASES: CaseStudy[] = [
  {
    slug: "novartis-section-3d",
    shortTitle: "Novartis and Section 3(d)",
    kind: "public",
    label: "Public case",
    title: "A new crystal form of a known cancer drug was refused under Section 3(d)",
    situation:
      "Novartis applied in India for the beta crystalline form of imatinib mesylate, a salt of a compound already known. The application relied on improved bioavailability.",
    finding:
      "The Supreme Court held that Section 3(d) requires enhanced therapeutic efficacy, and that better bioavailability on its own did not show it. The patent was refused.",
    action:
      "The check flags salt, polymorph and ester forms of known drugs, and tells you which evidence the application will need.",
    figure: { value: "Refused", caption: "A new crystal form of a known drug, without efficacy data" },
    source: "Novartis AG v. Union of India, (2013) 6 SCC 1",
  },
  {
    slug: "published-before-filing",
    shortTitle: "Published before filing",
    kind: "illustrative",
    label: "Illustrative scenario",
    title: "A paper went to a journal eight months before anyone thought about filing",
    situation:
      "A group publishes a new kinase inhibitor scaffold in a journal, assuming they have 12 months to file in India.",
    finding:
      "A journal article is not covered by Section 31, so novelty in the compound was lost on the publication date, in India and abroad.",
    action:
      "The check pivots to what is still open: an improved synthetic route or a further compound that was not in the paper.",
    figure: { value: "0 days", caption: "Grace period for a journal article" },
  },
  {
    slug: "cheaper-route",
    shortTitle: "A shorter route to a generic drug",
    kind: "illustrative",
    label: "Illustrative scenario",
    title: "A generic drug made in four steps instead of seven",
    situation:
      "A process chemistry lab finds a shorter route to a generic drug's active ingredient that avoids an imported reagent.",
    finding:
      "The compound is long known, so it can't be patented. Each step searched has precedent, but not in this sequence, so the route may be patentable as a process.",
    action:
      "File a provisional on the process before the paper goes out, and set out what makes the route different.",
    figure: { value: "7 → 4", caption: "Synthetic steps" },
  },
  {
    slug: "learned-society",
    shortTitle: "A paper read before a society",
    kind: "illustrative",
    label: "Illustrative scenario",
    title: "A result was read before a learned society, then the clock started",
    situation:
      "A researcher presents unpublished results as a paper read before a learned society, then asks whether they can still file.",
    finding:
      "This is one of the few disclosures Section 31 can cover. India may allow 12 months from that date, but foreign rights are probably already gone.",
    action:
      "Confirm eligibility with a patent agent this week, then file in India before the date shown.",
    figure: { value: "12 months", caption: "Possible India window, if eligible" },
  },
];

export function getCase(slug: string): CaseStudy | undefined {
  return CASES.find((c) => c.slug === slug);
}
