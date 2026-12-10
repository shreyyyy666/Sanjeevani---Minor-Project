import { describe, expect, it } from "vitest";

import { CASES, getCase } from "@/lib/cases";
import { describeUrgency, formatDeadline, formatDays, parseClockResponse } from "@/lib/deadline";
import { FAQS } from "@/lib/faq";
import { PAGES, SITE, absoluteUrl, pageMeta } from "@/lib/site";
import { breadcrumbSchema, faqSchema, organizationSchema } from "@/lib/schema";

const HYPE = [
  "revolutionary",
  "seamless",
  "cutting-edge",
  "unlock",
  "supercharge",
  "ai-powered",
  "game-changing",
  "effortless",
  "next-gen",
  "empower",
];

describe("site pages", () => {
  it("gives every page a unique title", () => {
    const titles = Object.values(PAGES).map((p) => p.title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("gives every page a unique meta description of search-friendly length", () => {
    const descriptions = Object.values(PAGES).map((p) => p.description);
    expect(new Set(descriptions).size).toBe(descriptions.length);
    for (const d of descriptions) {
      expect(d.length).toBeGreaterThanOrEqual(70);
      expect(d.length).toBeLessThanOrEqual(160);
    }
  });

  it("keeps titles under 60 characters", () => {
    for (const p of Object.values(PAGES)) expect(p.title.length).toBeLessThanOrEqual(60);
  });

  it("uses no hype words in titles or descriptions", () => {
    for (const p of Object.values(PAGES)) {
      const text = `${p.title} ${p.description}`.toLowerCase();
      for (const word of HYPE) expect(text).not.toContain(word);
    }
  });

  it("builds absolute URLs from the site origin", () => {
    expect(absoluteUrl("/faq")).toBe(`${SITE.url}/faq`);
    expect(absoluteUrl("/")).toBe(SITE.url);
  });

  it("produces Next metadata with canonical and social image", () => {
    const meta = pageMeta("faq");
    expect(meta.title).toBe(PAGES.faq.title);
    expect(meta.alternates?.canonical).toBe("/faq");
    expect(meta.openGraph?.title).toBe(PAGES.faq.title);
  });

  it("states the response-time promise in measurable terms", () => {
    expect(SITE.responsePromise.deadline).toMatch(/seconds/);
    expect(SITE.responsePromise.report).toMatch(/two working days/);
  });
});

describe("structured data", () => {
  it("builds a breadcrumb list with positions and absolute URLs", () => {
    const schema = breadcrumbSchema([
      { name: "Home", href: "/" },
      { name: "FAQ", href: "/faq" },
    ]);
    expect(schema["@type"]).toBe("BreadcrumbList");
    expect(schema.itemListElement).toHaveLength(2);
    expect(schema.itemListElement[1]).toMatchObject({
      position: 2,
      name: "FAQ",
      item: `${SITE.url}/faq`,
    });
  });

  it("builds an FAQPage from the five FAQs", () => {
    const schema = faqSchema(FAQS);
    expect(schema["@type"]).toBe("FAQPage");
    expect(schema.mainEntity).toHaveLength(5);
    expect(schema.mainEntity[0]["@type"]).toBe("Question");
    expect(schema.mainEntity[0].acceptedAnswer["@type"]).toBe("Answer");
  });

  it("builds a local organisation schema with an Indian address", () => {
    const schema = organizationSchema();
    expect(schema["@type"]).toEqual(expect.arrayContaining(["Organization", "LocalBusiness"]));
    expect(schema.address.addressCountry).toBe("IN");
    expect(schema.url).toBe(SITE.url);
  });
});

describe("FAQ content", () => {
  it("has exactly five questions", () => {
    expect(FAQS).toHaveLength(5);
  });

  it("answers the grace-period question correctly", () => {
    const grace = FAQS.find((f) => /12 months/i.test(f.question));
    expect(grace).toBeDefined();
    // The core legal point: journal publication is not covered.
    expect(grace!.answer.toLowerCase()).toContain("journal");
    expect(grace!.answer.toLowerCase()).toContain("provisional");
  });
});

describe("case studies", () => {
  it("labels every non-public case as illustrative", () => {
    for (const c of CASES) {
      if (c.kind === "illustrative") expect(c.label).toMatch(/illustrative/i);
      if (c.kind === "public") expect(c.source).toBeTruthy();
    }
  });

  it("includes at least one real public case with a citation", () => {
    expect(CASES.some((c) => c.kind === "public" && c.source)).toBe(true);
  });

  it("has unique slugs and finds a case by slug", () => {
    const slugs = CASES.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(getCase(slugs[0])?.slug).toBe(slugs[0]);
    expect(getCase("missing")).toBeUndefined();
  });

  it("gives every case a short, specific name for titles and breadcrumbs", () => {
    for (const c of CASES) {
      expect(c.shortTitle.length).toBeGreaterThan(8);
      expect(`${c.shortTitle}: case study | Sanjeevani`.length).toBeLessThanOrEqual(60);
      expect(c.shortTitle).not.toMatch(/^\d/); // not just the figure
    }
  });

  it("gives every case a concrete outcome, not filler", () => {
    for (const c of CASES) {
      expect(c.finding.length).toBeGreaterThan(40);
      expect(c.action.length).toBeGreaterThan(20);
    }
  });
});

describe("deadline formatting", () => {
  it("formats an ISO date for Indian readers", () => {
    expect(formatDeadline("2027-02-01")).toBe("1 February 2027");
  });

  it("formats day counts with correct plurals", () => {
    expect(formatDays(1)).toBe("1 day");
    expect(formatDays(19)).toBe("19 days");
    expect(formatDays(0)).toBe("0 days");
    expect(formatDays(-5)).toBe("passed 5 days ago");
  });

  it("describes urgency in plain words, never alarmist caps", () => {
    expect(describeUrgency("act_now")).toBe("Act now");
    expect(describeUrgency("likely_lost")).toBe("Compound novelty likely lost");
    expect(describeUrgency("safe")).toBe("You have time");
  });

  it("parses a valid clock response", () => {
    const parsed = parseClockResponse({
      urgency: "act_now",
      india_deadline: "2026-06-20",
      days_remaining: 19,
      foreign_rights_available: true,
      recommended_action: "File a provisional application before that date.",
      caveats: ["Not legal advice."],
    });
    expect(parsed.urgency).toBe("act_now");
    expect(parsed.daysRemaining).toBe(19);
  });

  it("rejects a malformed clock response", () => {
    expect(() => parseClockResponse({ urgency: "boom" })).toThrow();
    expect(() => parseClockResponse(null)).toThrow();
  });
});
