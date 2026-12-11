// @vitest-environment node
/**
 * Design lint: enforces the Overstory Canopy visual rules, copy honesty,
 * and accessibility invariants on source.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

import { CASES } from "@/lib/cases";
import { DISCLOSURE_KINDS, URGENCIES, describeUrgency } from "@/lib/deadline";
import { FAQS } from "@/lib/faq";
import { PAGES, SITE } from "@/lib/site";

const SRC = join(__dirname, "..");

function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path, ext);
    return ext.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const TSX = files(SRC, /\.tsx$/);
const CSS = files(SRC, /\.css$/);
const source = (path: string) => readFileSync(path, "utf8");

function scan(paths: string[], pattern: RegExp, allow: (m: string) => boolean = () => false) {
  const hits: string[] = [];
  for (const path of paths) {
    for (const match of source(path).matchAll(pattern)) {
      if (!allow(match[0])) hits.push(`${relative(SRC, path)}: ${match[0]}`);
    }
  }
  return hits;
}

describe("typography", () => {
  it("uses no italics anywhere", () => {
    expect(scan(TSX, /(?<![\w-])italic\b/g)).toEqual([]);
    expect(scan(CSS, /font-style:\s*italic/g)).toEqual([]);
  });

  it("uses no ultra bold weights", () => {
    expect(scan(TSX, /\bfont-(?:black|extrabold)\b/g)).toEqual([]);
  });

  it("defines the Overstory sans, serif, and mono font variables", () => {
    const css = CSS.map(source).join("\n");
    expect(css).toContain("--ovs-sans:");
    expect(css).toContain("--ovs-serif:");
    expect(css).toContain("--ovs-mono:");
  });
});

describe("surface and theme tokens", () => {
  it("defines Overstory Canopy daylight and dusk colour tokens", () => {
    const css = CSS.map(source).join("\n");
    for (const token of ["--ovs-ink:", "--ovs-ink2:", "--ovs-paper:", "--ovs-card:", "--ovs-mist:", "--ovs-forest:", "--ovs-accent:", "--ovs-soft:"]) {
      expect(css).toContain(token);
    }
    expect(css).toContain('[data-scheme="dark"]');
  });
});

describe("motion", () => {
  it("honours prefers-reduced-motion across animated components", () => {
    const css = CSS.map(source).join("\n");
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    for (const selector of [".ovs-sway", ".ovs-dapple", ".ovs-plan-ring", ".ovs-fold", ".reveal-under", ".btn-primary"]) {
      expect(block).toContain(selector);
    }
  });

  it("never animates layout/reveal utility classes faster than 200ms", () => {
    const fast = scan(CSS, /--t-[\w-]+:\s*(\d+)ms/g, (m) => Number(m.match(/(\d+)ms/)![1]) >= 200);
    expect(fast).toEqual([]);
    expect(scan(TSX, /duration-(?:\d{1,2}|1\d\d)\b/g)).toEqual([]);
  });
});

describe("honesty", () => {
  it("never implies pilot partners that don't exist yet", () => {
    const pages = TSX.map(source).join("\n");
    expect(pages).not.toMatch(/working with a small number|our pilot institutions/i);
  });

  it("keeps sample dates in the future", () => {
    const today = new Date().toISOString().slice(0, 10);
    const sample = ["components/ReportCard.tsx", "components/CursorReveal.tsx"]
      .map((f) => source(join(SRC, f)))
      .join("\n");
    const months = "January|February|March|April|May|June|July|August|September|October|November|December";
    for (const m of sample.matchAll(new RegExp(`(\\d{1,2}) (${months}) (\\d{4})`, "g"))) {
      const iso = new Date(`${m[1]} ${m[2]} ${m[3]} UTC`).toISOString().slice(0, 10);
      expect(iso >= today, `${m[0]} is in the past`).toBe(true);
    }
  });
});

describe("copy", () => {
  const DATA_TOKENS = [
    /\b\d+-[a-z]/gi,
    /\b[a-z]+-\d/gi,
    /\(\d+H\)-one/g,
    /\bi-PrOH\b/g,
    /\bN,N-dimethylaniline\b/g,
    /\d{4}-\d{2}-\d{2}/g,
  ];

  function copyHyphens(text: string): string[] {
    let cleaned = text;
    for (const token of DATA_TOKENS) cleaned = cleaned.replace(token, " ");
    return cleaned.match(/[A-Za-z]-[A-Za-z]|\s-\s|–|—/g) ?? [];
  }

  it("has no hyphens or dashes in page copy", () => {
    const strings = [
      ...Object.values(PAGES).flatMap((p) => [p.title, p.description, p.label]),
      ...FAQS.flatMap((f) => [f.question, f.answer]),
      ...CASES.flatMap((c) => [c.title, c.situation, c.finding, c.action, c.label, c.figure.caption]),
      ...DISCLOSURE_KINDS.map((d) => d.label),
      ...URGENCIES.map(describeUrgency),
      SITE.tagline,
      SITE.responsePromise.deadline,
      SITE.responsePromise.report,
    ];
    const offenders = strings.filter((s) => copyHyphens(s).length > 0);
    expect(offenders).toEqual([]);
  });

  it("has no hyphens or dashes in JSX text", () => {
    const hits: string[] = [];
    for (const path of TSX) {
      for (const m of source(path).matchAll(/(?<!=)>([^<>{}]+)</g)) {
        const text = m[1].trim();
        if (text && copyHyphens(text).length) hits.push(`${relative(SRC, path)}: ${text.slice(0, 60)}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("uses no banned filler words", () => {
    const banned =
      /revolution|supercharge|cutting edge|effortless|transform your workflow|next level|harness the power|world class|seamless|game.changing|unlock|empower/i;
    expect(scan(TSX, />[^<]*</g).filter((h) => banned.test(h))).toEqual([]);
  });

  it("uses no exclamation marks in interface copy", () => {
    const hits: string[] = [];
    for (const path of TSX) {
      for (const m of source(path).matchAll(/(?<!=)>([^<>{}]+)</g)) {
        if (m[1].includes("!")) hits.push(`${relative(SRC, path)}: ${m[1].trim().slice(0, 60)}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
