// @vitest-environment node
/**
 * Design lint: the visual rules from docs/design.md and SKILL.md, enforced on
 * source so a violation fails CI instead of waiting for a review.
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

/** Every match of `pattern` across files, as "file: match". */
function scan(paths: string[], pattern: RegExp, allow: (m: string) => boolean = () => false) {
  const hits: string[] = [];
  for (const path of paths) {
    for (const match of source(path).matchAll(pattern)) {
      if (!allow(match[0])) hits.push(`${relative(SRC, path)}: ${match[0]}`);
    }
  }
  return hits;
}

// Spacing table (SKILL.md B2) in Tailwind units of 4px: 0 2 4 8 12 16 24 32 40 48 64 80 96 px.
const ALLOWED_SPACING = new Set(["0", "0.5", "1", "2", "3", "4", "6", "8", "10", "12", "16", "20", "24", "px"]);

describe("typography", () => {
  it("never uses arbitrary font sizes or line heights", () => {
    expect(scan(TSX, /\b(?:text|leading)-\[[^\]]+\]/g)).toEqual([]);
  });

  it("styles text with named text styles, not raw size utilities", () => {
    expect(scan(TSX, /(?<![\w-])(?:[a-z]+:)*text-(?:xs|sm|base|lg|xl|[2-9]xl)\b/g)).toEqual([]);
  });

  it("uses no italics", () => {
    expect(scan(TSX, /(?<![\w-])italic\b/g)).toEqual([]);
    expect(scan(CSS, /font-style:\s*italic/g)).toEqual([]);
  });

  it("uses no banned typefaces and no ultra bold", () => {
    expect(scan([...TSX, ...CSS], /\b(?:Inter|Roboto|Arial|Helvetica|Open Sans)\b/g)).toEqual([]);
    expect(scan(TSX, /\bfont-(?:black|extrabold)\b/g)).toEqual([]);
  });
});

describe("spacing", () => {
  it("only uses values from the spacing table", () => {
    const hits = scan(
      TSX,
      /(?<![\w-])-?(?:[a-z]+:)*(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-x|space-y)-(\[[^\]]+\]|\d+(?:\.\d+)?|px)(?![\w.])/g,
      (m) => ALLOWED_SPACING.has(m.split("-").pop()!),
    );
    expect(hits).toEqual([]);
  });
});

describe("shape and surface", () => {
  it("never puts a border on only one side of a card", () => {
    expect(scan(TSX, /(?<![\w-])(?:[a-z]+:)*border-[lr](?:-\d+)?\b/g)).toEqual([]);
    expect(scan(CSS, /border-(?:left|right)\s*:/g)).toEqual([]);
  });

  it("has no gradients anywhere", () => {
    expect(scan([...TSX, ...CSS], /gradient/gi)).toEqual([]);
  });

  it("defines colours in OKLCH", () => {
    const css = CSS.map(source).join("\n");
    const tokenLines = css.split("\n").filter((l) => /^\s*--(?:cream|teal|pink|ink|rule|on-)[\w-]*:/.test(l));
    expect(tokenLines.length).toBeGreaterThan(8);
    for (const line of tokenLines) expect(line).toMatch(/oklch\(|var\(/);
  });
});

describe("motion", () => {
  it("never uses browser default easing", () => {
    expect(scan(TSX, /(?<![\w-])ease-(?:linear|in|out|in-out)\b/g)).toEqual([]);
    expect(scan(CSS, /(?:transition|animation)[^;]*\b(?:ease|linear|ease-in-out|ease-in|ease-out)\b(?!-)/g)).toEqual([]);
  });

  it("never animates faster than 200ms", () => {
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
  // Chemical names and identifiers are data, not copy, so they may keep hyphens.
  const DATA_TOKENS = [
    /\b\d+-[a-z]/gi, // 4-chloroquinazoline, 3-ethynylaniline
    /\b[a-z]+-\d/gi, // quinazolin-4
    /\(\d+H\)-one/g,
    /\bi-PrOH\b/g,
    /\bN,N-dimethylaniline\b/g,
    /\d{4}-\d{2}-\d{2}/g, // ISO dates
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
