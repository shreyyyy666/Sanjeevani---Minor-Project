import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PAGES = [
  "/",
  "/how-it-works",
  "/case-studies",
  "/case-studies/novartis-section-3d",
  "/faq",
  "/check",
  "/pilot",
  "/thank-you",
  "/privacy",
  "/terms",
  "/workspace",
  "/workspace/new",
];

const CLOCK_OK = {
  urgency: "act_now",
  indiaDeadline: "2027-01-15",
  daysRemaining: 36,
  foreignRightsAvailable: true,
  recommendedAction: "File a provisional application before the paper goes out.",
  caveats: ["Not legal advice. A registered patent agent must confirm dates and eligibility."],
};

async function meta(page: Page, selector: string) {
  return page.locator(selector).first().getAttribute("content");
}

test.describe("every page", () => {
  for (const path of PAGES) {
    test(`${path} meets the page contract`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);

      await expect(page.locator("h1")).toHaveCount(1);
      expect((await page.title()).length).toBeGreaterThan(10);
      expect((await meta(page, 'meta[name="description"]'))?.length).toBeGreaterThan(60);
      expect(await meta(page, 'meta[property="og:image"]')).toContain("/opengraph-image");

      const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
      if (path === "/") await expect(crumbs).toHaveCount(0);
      else await expect(crumbs).toBeVisible();

      const missingAlt = await page.locator("img:not([alt])").count();
      expect(missingAlt).toBe(0);
    });
  }

  test("titles and descriptions are unique across pages", async ({ page }) => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const path of PAGES) {
      await page.goto(path);
      titles.add(await page.title());
      descriptions.add((await meta(page, 'meta[name="description"]')) ?? "");
    }
    expect(titles.size).toBe(PAGES.length);
    expect(descriptions.size).toBe(PAGES.length);
  });
});

test.describe("accessibility", () => {
  for (const path of PAGES) {
    test(`${path} has no serious or critical axe violations`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
    });
  }

  test("dusk theme has no serious or critical axe violations on home and workspace", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.getByRole("button", { name: "Switch to dusk" }).click();
    await expect(page.locator(".ovs-root")).toHaveAttribute("data-scheme", "dark");

    for (const path of ["/", "/workspace/new", "/check"]) {
      await page.goto(path);
      await expect(page.locator(".ovs-root")).toHaveAttribute("data-scheme", "dark");
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`), path).toEqual([]);
    }
  });
});

test.describe("Overstory Canopy design rules hold in the rendered page", () => {
  test("canopy photo loads, no emoji in navigation, and Overstory typography applies", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-hero] [data-photo]")).toBeVisible();

    const navText = (await page.locator('nav[aria-label="Main"], nav[aria-label="Mobile"]').allTextContents()).join(" ");
    expect(navText.length).toBeGreaterThan(10);
    expect(navText).not.toMatch(/\p{Extended_Pictographic}/u);

    const heroFont = await page.locator("h1").evaluate((el) => getComputedStyle(el).fontFamily);
    expect(heroFont.toLowerCase()).toMatch(/inter/);
  });

  test("daylight and dusk theme switch updates root attributes and persists", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: /switch to dusk/i });
    await toggle.click();
    await expect(page.locator(".ovs-root")).toHaveAttribute("data-scheme", "dark");
    await page.reload();
    await expect(page.locator(".ovs-root")).toHaveAttribute("data-scheme", "dark");
  });

  test("Overstory interactive sections respond cleanly", async ({ page }) => {
    await page.goto("/");

    // Capabilities accordion opens
    const capBtn = page.getByRole("button", { name: /filing deadline clock/i });
    await capBtn.scrollIntoViewIfNeeded();
    await expect(capBtn).toHaveAttribute("aria-expanded", "false");
    await capBtn.click();
    await expect(capBtn).toHaveAttribute("aria-expanded", "true");

    // Quote switcher advances
    const nextQuote = page.getByRole("button", { name: "Next statement" });
    await nextQuote.scrollIntoViewIfNeeded();
    await nextQuote.click();
    await expect(page.getByText("Patents Act, 1970").first()).toBeVisible();

    // Mode toggle switches Individual lab <-> University TTO
    const ttoBtn = page.getByRole("button", { name: /university tto/i });
    await ttoBtn.scrollIntoViewIfNeeded();
    await ttoBtn.click();
    await expect(ttoBtn).toHaveAttribute("aria-pressed", "true");
    const cohortMetric = page.getByText("papers · TTO cohort");
    await cohortMetric.scrollIntoViewIfNeeded();
    await expect(cohortMetric).toBeVisible();
  });

  test("utilities win over base styles: nav links plain, footer links readable on forest", async ({ page, isMobile }) => {
    await page.goto("/");
    if (!isMobile) {
      const nav = page.getByRole("navigation", { name: "Main" }).getByRole("link").first();
      expect(await nav.evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe("none");
    }
    const footerLink = page.getByRole("contentinfo").getByRole("link", { name: "FAQ" });
    const [link, band] = await Promise.all([
      footerLink.evaluate((el) => getComputedStyle(el).color),
      page.getByRole("contentinfo").evaluate((el) => getComputedStyle(el).backgroundColor),
    ]);
    expect(link).not.toBe(band);
  });

  test("mobile menu covers the whole screen", async ({ page, isMobile }) => {
    test.skip(!isMobile, "phones only");
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    const box = await page.getByTestId("mobile-panel").boundingBox();
    const viewport = page.viewportSize()!;
    expect(box).toMatchObject({ x: 0, y: 0 });
    expect(Math.round(box!.width)).toBe(viewport.width);
    expect(Math.round(box!.height)).toBeGreaterThanOrEqual(viewport.height - 1);
  });

  test("no italic text anywhere", async ({ page }) => {
    await page.goto("/");
    const italic = await page.evaluate(
      () => Array.from(document.querySelectorAll("body *")).filter((el) => getComputedStyle(el).fontStyle === "italic").length,
    );
    expect(italic).toBe(0);
  });

  test("footer links to privacy and terms; nav marks the current page", async ({ page, isMobile }) => {
    await page.goto("/faq");
    await expect(page.getByRole("contentinfo").getByRole("link", { name: "Privacy policy" })).toBeVisible();
    await expect(page.getByRole("contentinfo").getByRole("link", { name: "Terms of use" })).toBeVisible();
    if (!isMobile) {
      await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "FAQ" })).toHaveAttribute(
        "aria-current",
        "page",
      );
    }
  });

  test("no horizontal overflow at 390px", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    for (const path of ["/", "/how-it-works", "/pilot", "/case-studies", "/workspace/new"]) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
    await context.close();
  });
});

test.describe("the deadline checker", () => {
  test("hero action is above the fold", async ({ page }) => {
    await page.goto("/");
    const action = page.locator("#hero").getByRole("link", { name: "Start an analysis" });
    const box = await action.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  });

  test("hero action is above the fold on a small phone (375x667)", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 667 }, isMobile: true });
    const page = await context.newPage();
    await page.goto("/");
    const box = await page.locator("#hero").getByRole("link", { name: "Start an analysis" }).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(667);
    await context.close();
  });

  test("returns a deadline from the API", async ({ page }) => {
    await page.route("**/api/clock", (route) => route.fulfill({ json: CLOCK_OK }));
    await page.goto("/check");
    await page.getByLabel("What has been made public?").selectOption("journal_article");
    await page.getByLabel(/when was it, or when will it be/i).fill("2027-01-15");
    await page.getByRole("button", { name: "Check my deadline" }).click();

    const result = page.getByRole("status");
    await expect(result.getByText("Act now")).toBeVisible();
    await expect(result.getByText("15 January 2027")).toBeVisible();
    await expect(result.getByText("36 days")).toBeVisible();
  });

  test("shows a recoverable message when the backend is down", async ({ page }) => {
    await page.goto("/check");
    await page.getByRole("button", { name: "Check my deadline" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /try again/i })).toBeVisible();
  });
});

test.describe("sticky mobile CTA", () => {
  test("appears after scrolling past the hero, on phones only", async ({ page, isMobile }) => {
    await page.goto("/");
    const bar = page.getByTestId("sticky-cta");
    if (!isMobile) {
      await expect(bar).toBeHidden();
      return;
    }
    await expect(bar).toHaveAttribute("data-visible", "false");
    await page.evaluate(() => window.scrollTo(0, 2600));
    await expect(bar).toHaveAttribute("data-visible", "true");
  });
});

test.describe("routing and SEO files", () => {
  test("unknown pages get the custom 404", async ({ page }) => {
    const response = await page.goto("/no-such-page");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("never published");
    await expect(page.getByRole("link", { name: "Go to the homepage" })).toBeVisible();
  });

  test("robots.txt and sitemap.xml are served", async ({ request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /api/");
    expect(robots).toContain("Sitemap:");
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).toContain("/case-studies/novartis-section-3d");
  });

  test("the social share image renders", async ({ request }) => {
    const image = await request.get("/opengraph-image");
    expect(image.status()).toBe(200);
    expect(image.headers()["content-type"]).toContain("image/png");
  });

  test("structured data is present and valid JSON", async ({ page }) => {
    await page.goto("/faq");
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const types = blocks.map((b) => JSON.parse(b)["@type"]).flat();
    expect(types).toEqual(expect.arrayContaining(["FAQPage", "BreadcrumbList", "LocalBusiness", "WebSite"]));
  });

  test("security headers are set", async ({ request }) => {
    const response = await request.get("/");
    const headers = response.headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("internal links all resolve", async ({ page, request }) => {
    await page.goto("/");
    const hrefs = await page
      .locator('a[href^="/"]')
      .evaluateAll((links) => Array.from(new Set(links.map((a) => a.getAttribute("href")!))));
    for (const href of hrefs) {
      const status = (await request.get(href)).status();
      expect(status, href).toBe(200);
    }
  });
});

test.describe("pilot form", () => {
  test("works without JavaScript and lands on the thank-you page", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/pilot");
    await page.getByLabel("Your name").fill("Dr. A. Rao");
    await page.getByLabel("Work email").fill("a.rao@university.ac.in");
    await page.getByLabel("Institution").fill("Example Institute of Science");
    await page.getByLabel("Your role").selectOption("tech_transfer");
    await page.getByRole("button", { name: "Request a pilot place" }).click();
    await expect(page).toHaveURL(/\/thank-you$/);
    await context.close();
  });

  test("a bad email comes back with a field error, not personal data in the URL", async ({ page }) => {
    const response = await page.request.post("/api/pilot", {
      form: { name: "Dr. A. Rao", email: "nope", institution: "X", role: "tech_transfer" },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(303);
    const location = response.headers()["location"];
    expect(location).toContain("error=email");
    expect(location).not.toContain("Rao");
  });
});

test.describe("the analysis workspace", () => {
  const METHODS =
    "4-chloroquinazoline (3a). To a stirred solution of quinazolin-4(3H)-one in POCl3 was added " +
    "N,N-dimethylaniline at r.t. to give 3a (86%). 7b. A solution of 3a and 3-ethynylaniline in " +
    "isopropanol was heated at reflux to afford 7b (78%).";

  const DETECTION = {
    molecules: [
      {
        name: "4-chloroquinazoline",
        smiles: "Clc1ncnc2ccccc12",
        inchikey: "GVRRXASZZAKBMN-UHFFFAOYSA-N",
        source: "name",
        start: 0,
        end: 19,
        evidence: "4-chloroquinazoline (3a).",
        label: "3a",
        mentions: 1,
        formula: "C8H5ClN2",
        heavy_atoms: 11,
      },
    ],
    unresolved_labels: ["7b"],
    name_resolution: true,
    truncated: false,
  };

  const PROFILE = {
    smiles: "Clc1ncnc2ccccc12",
    inchikey: "GVRRXASZZAKBMN-UHFFFAOYSA-N",
    formula: "C8H5ClN2",
    molecular_weight: 164.59,
    logp: 2.28,
    tpsa: 25.8,
    hbd: 0,
    hba: 2,
    rotatable_bonds: 0,
    rings: 2,
    aromatic_rings: 2,
    heavy_atoms: 11,
    lipinski_violations: 0,
    qed: 0.56,
    sa_score: 1.8,
    murcko_scaffold: "c1ccc2ncncc2c1",
    had_salt: false,
    stripped_fragments: [],
    svg: "<svg viewBox='0 0 100 80'><path d='M10 10 L90 70' stroke='currentColor'/></svg>",
  };

  test("an empty workspace offers a way to start", async ({ page }) => {
    await page.goto("/workspace");
    await expect(page.getByText(/nothing here yet/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /start an analysis/i })).toHaveAttribute(
      "href",
      "/workspace/new",
    );
  });

  test("reads text, lists the molecules, profiles one and asks about routes", async ({ page }) => {
    await page.route("**/api/analysis/detect", (route) => route.fulfill({ json: DETECTION }));
    await page.route("**/api/analysis/profile", (route) => route.fulfill({ json: PROFILE }));
    await page.route("**/api/analysis/routes", (route) =>
      route.fulfill({
        json: { status: "not_configured", message: "Route search is not configured on this deployment.", routes: [] },
      }),
    );

    await page.goto("/workspace/new");
    await page.getByLabel(/paste the text/i).fill(METHODS);
    await page.getByRole("button", { name: "Find the molecules" }).click();

    await expect(page).toHaveURL(/\/workspace\/[0-9a-z-]+$/i);
    await expect(page.getByRole("list", { name: /molecules found/i })).toBeVisible();
    await expect(page.getByText("C8H5ClN2").first()).toBeVisible();
    await expect(page.getByTestId("structure-drawing").locator("svg")).toBeVisible();
    await expect(page.getByRole("region", { name: /needs a structure/i }).getByText("7b")).toBeVisible();

    await page.getByRole("button", { name: /how could this be made/i }).click();
    await expect(page.getByText(/route search is not configured/i)).toBeVisible();
  });

  test("the analysis survives a reload, because it lives in this browser", async ({ page }) => {
    await page.route("**/api/analysis/detect", (route) => route.fulfill({ json: DETECTION }));
    await page.route("**/api/analysis/profile", (route) => route.fulfill({ json: PROFILE }));

    await page.goto("/workspace/new");
    await page.getByLabel(/paste the text/i).fill(METHODS);
    await page.getByRole("button", { name: "Find the molecules" }).click();
    await expect(page.getByText("C8H5ClN2").first()).toBeVisible();

    await page.reload();
    await expect(page.getByText("4-chloroquinazoline").first()).toBeVisible();

    await page.goto("/workspace");
    const saved = page.getByRole("list", { name: /saved analyses/i }).getByRole("listitem");
    await expect(saved.first()).toContainText(/1 molecules?/i);
  });

  test("an analysis from another browser says so instead of looking broken", async ({ page }) => {
    await page.goto("/workspace/does-not-exist");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/not in this browser/i);
    await expect(page.getByRole("link", { name: /start an analysis/i })).toBeVisible();
  });

  test("a failed read keeps the text and explains itself", async ({ page }) => {
    await page.route("**/api/analysis/detect", (route) =>
      route.fulfill({ status: 502, json: { error: "The analysis service could not read that text." } }),
    );
    await page.goto("/workspace/new");
    await page.getByLabel(/paste the text/i).fill(METHODS);
    await page.getByRole("button", { name: "Find the molecules" }).click();

    await expect(page.getByRole("alert").filter({ hasText: /could not read/i })).toBeVisible();
    await expect(page.getByLabel(/paste the text/i)).toHaveValue(METHODS);
  });

  test("analysis pages are not indexed, since they hold unpublished work", async ({ page }) => {
    await page.goto("/workspace/anything");
    const robots = await page.locator('meta[name="robots"]').first().getAttribute("content");
    expect(robots).toContain("noindex");
  });
});
