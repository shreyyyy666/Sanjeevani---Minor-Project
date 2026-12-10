import type { Metadata } from "next";

/**
 * Site-wide facts. Anything marked TODO needs a real value before launch;
 * see docs/memory.md, "Assumptions that need a human".
 */
export const SITE = {
  name: "Sanjeevani",
  // TODO: set NEXT_PUBLIC_SITE_URL to the production domain.
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sanjeevani.example").replace(/\/$/, ""),
  tagline: "Check before you publish.",
  responsePromise: {
    deadline: "Your filing deadline in seconds",
    report: "A full prior art report within two working days",
  },
  // TODO: real organisation details for the local schema.
  organisation: {
    legalName: "Sanjeevani IP Research",
    email: "hello@sanjeevani.example",
    streetAddress: "TODO street address",
    locality: "Bengaluru",
    region: "Karnataka",
    postalCode: "560001",
    country: "IN",
  },
} as const;

export type PageKey =
  | "home"
  | "howItWorks"
  | "caseStudies"
  | "faq"
  | "check"
  | "pilot"
  | "thankYou"
  | "privacy"
  | "terms"
  | "workspace"
  | "workspaceNew"
  | "workspaceAnalysis";

export interface PageInfo {
  path: string;
  /** Short name for navigation and breadcrumbs. */
  label: string;
  title: string;
  description: string;
}

export const PAGES: Record<PageKey, PageInfo> = {
  home: {
    path: "/",
    label: "Home",
    title: "Sanjeevani: check your compound before you publish",
    description:
      "Find out if your compound or synthetic route is already patented, and your real filing deadline under Indian law, before a journal decides for you.",
  },
  howItWorks: {
    path: "/how-it-works",
    label: "How it works",
    title: "How Sanjeevani checks a manuscript | Sanjeevani",
    description:
      "Five steps from draft paper to filing decision: deadline first, structure confirmation, prior art search, the Section 3(d) screen, and a one page report.",
  },
  caseStudies: {
    path: "/case-studies",
    label: "Case studies",
    title: "Case studies: public cases and worked examples | Sanjeevani",
    description:
      "How the check reads real situations, from the Novartis Section 3(d) ruling to a paper published before filing. Illustrative examples are labelled.",
  },
  faq: {
    path: "/faq",
    label: "FAQ",
    title: "Patent timing questions, answered | Sanjeevani",
    description:
      "Does India give you 12 months after publishing? What does a provisional cost? Who sees your manuscript? Five plain answers for researchers.",
  },
  check: {
    path: "/check",
    label: "Check my deadline",
    title: "Check your patent filing deadline | Sanjeevani",
    description:
      "Tell us what you have published or plan to publish, and when. Get your Indian filing deadline and whether foreign rights survive, in seconds.",
  },
  pilot: {
    path: "/pilot",
    label: "Join the pilot",
    title: "Join the technology transfer pilot | Sanjeevani",
    description:
      "For university technology transfer offices: run Sanjeevani on real papers before submission, with every report reviewed by a registered patent agent.",
  },
  thankYou: {
    path: "/thank-you",
    label: "Thank you",
    title: "Request received | Sanjeevani",
    description:
      "We have your request. Here is what happens next and when you will hear from us, including the two working day report promise.",
  },
  privacy: {
    path: "/privacy",
    label: "Privacy policy",
    title: "Privacy policy | Sanjeevani",
    description:
      "What we collect, what we never collect, how long manuscripts are kept, and your rights under India's Digital Personal Data Protection Act.",
  },
  workspace: {
    path: "/workspace",
    label: "Workspace",
    title: "Analysis workspace | Sanjeevani",
    description:
      "Read the molecules out of a methods section, profile each structure, and see how it could be made. Your analyses stay in your browser.",
  },
  workspaceNew: {
    path: "/workspace/new",
    label: "New analysis",
    title: "Read a piece of text | Sanjeevani",
    description:
      "Paste a methods section or an abstract. Sanjeevani converts the chemical names to structures locally and lists what it found.",
  },
  workspaceAnalysis: {
    path: "/workspace",
    label: "Analysis",
    title: "Analysis | Sanjeevani",
    description:
      "The molecules found in your text, what is known about each structure, and how it could be made. Stored in this browser only.",
  },
  terms: {
    path: "/terms",
    label: "Terms of use",
    title: "Terms of use | Sanjeevani",
    description:
      "The rules for using Sanjeevani: it is a search aid, not legal advice, and a registered patent agent must review a report before you act on it.",
  },
};

/** Primary navigation, in order. No emoji, no icons. */
export const NAV: PageKey[] = ["workspace", "howItWorks", "caseStudies", "faq"];

const SHARE_IMAGE_ALT =
  "Sanjeevani: know if your compound is new, and when to file, before you publish.";

export function absoluteUrl(path: string): string {
  return path === "/" ? SITE.url : `${SITE.url}${path}`;
}

/** Next.js metadata for a page: unique title, description, canonical and social card. */
export function pageMeta(key: PageKey): Metadata {
  const page = PAGES[key];
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: page.path },
    // A page-level openGraph replaces the root one, so the share image is
    // named explicitly or inner pages would lose it.
    openGraph: {
      title: page.title,
      description: page.description,
      url: page.path,
      siteName: SITE.name,
      locale: "en_IN",
      type: "website",
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: SHARE_IMAGE_ALT }],
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.description,
      images: ["/opengraph-image"],
    },
  };
}
