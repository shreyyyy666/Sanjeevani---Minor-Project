// @vitest-environment node
import { describe, expect, it } from "vitest";

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { securityHeaders } from "@/lib/security-headers";
import { CASES } from "@/lib/cases";
import { SITE } from "@/lib/site";

describe("robots.txt", () => {
  it("allows crawling, blocks API and thank-you, and points at the sitemap", () => {
    const result = robots();
    const rules = Array.isArray(result.rules) ? result.rules[0] : result.rules;
    expect(rules.allow).toBe("/");
    expect(rules.disallow).toEqual(["/api/"]);
    // /thank-you must stay crawlable so crawlers can read its noindex.
    expect(rules.disallow).not.toContain("/thank-you");
    expect(result.sitemap).toBe(`${SITE.url}/sitemap.xml`);
  });
});

describe("sitemap.xml", () => {
  const entries = sitemap();
  const urls = entries.map((e) => e.url);

  it("lists every public page and every case study", () => {
    for (const path of ["", "/how-it-works", "/case-studies", "/faq", "/check", "/pilot", "/privacy", "/terms"]) {
      expect(urls).toContain(`${SITE.url}${path}`);
    }
    for (const c of CASES) expect(urls).toContain(`${SITE.url}/case-studies/${c.slug}`);
  });

  it("leaves out pages that shouldn't be indexed", () => {
    expect(urls.some((u) => u.includes("thank-you"))).toBe(false);
    expect(urls.some((u) => u.includes("/api/"))).toBe(false);
  });

  it("has no duplicates", () => {
    expect(new Set(urls).size).toBe(urls.length);
  });
});

describe("security headers", () => {
  const headers = Object.fromEntries(securityHeaders.map((h) => [h.key.toLowerCase(), h.value]));

  it("sets the baseline hardening headers", () => {
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["strict-transport-security"]).toMatch(/max-age=\d{8,}/);
    expect(headers["permissions-policy"]).toMatch(/camera=\(\)/);
  });

  it("forbids framing and plugins in the CSP", () => {
    const csp = headers["content-security-policy"];
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
  });

  it("allows only Google Analytics as a third-party script origin", () => {
    const scriptSrc = headers["content-security-policy"].split(";").find((d) => d.trim().startsWith("script-src"))!;
    const origins = scriptSrc.split(/\s+/).filter((t) => t.startsWith("https://"));
    expect(origins).toEqual(["https://www.googletagmanager.com"]);
  });
});
