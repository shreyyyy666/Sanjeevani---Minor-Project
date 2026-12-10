import type { MetadataRoute } from "next";

import { CASES } from "@/lib/cases";
import { PAGES, absoluteUrl, type PageKey } from "@/lib/site";

// A fixed date, not `new Date()`: it should change when content changes,
// and a fixed value keeps the route fully static.
const CONTENT_UPDATED = new Date("2026-12-10T00:00:00Z");

const INDEXED: { key: PageKey; priority: number }[] = [
  { key: "home", priority: 1 },
  { key: "check", priority: 0.9 },
  { key: "workspace", priority: 0.9 },
  { key: "workspaceNew", priority: 0.6 },
  { key: "howItWorks", priority: 0.8 },
  { key: "faq", priority: 0.7 },
  { key: "caseStudies", priority: 0.7 },
  { key: "pilot", priority: 0.6 },
  { key: "privacy", priority: 0.2 },
  { key: "terms", priority: 0.2 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...INDEXED.map(({ key, priority }) => ({
      url: absoluteUrl(PAGES[key].path),
      lastModified: CONTENT_UPDATED,
      changeFrequency: "monthly" as const,
      priority,
    })),
    ...CASES.map((c) => ({
      url: absoluteUrl(`/case-studies/${c.slug}`),
      lastModified: CONTENT_UPDATED,
      changeFrequency: "yearly" as const,
      priority: 0.5,
    })),
  ];
}
