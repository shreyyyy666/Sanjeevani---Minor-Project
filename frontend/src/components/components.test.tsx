import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { ConsentBanner, CookieSettingsButton } from "@/components/ConsentBanner";
import { CursorReveal } from "@/components/CursorReveal";
import { CylinderCarousel } from "@/components/CylinderCarousel";
import { DeadlineChecker } from "@/components/DeadlineChecker";
import { MobileMenu } from "@/components/MobileMenu";
import { PilotForm } from "@/components/PilotForm";
import { ReportCard } from "@/components/ReportCard";
import { StickyMobileCta } from "@/components/StickyMobileCta";
import { CASES } from "@/lib/cases";

function mockReducedMotion(reduce: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches: reduce && query.includes("reduce"),
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
}

function clockResponse(overrides: Record<string, unknown> = {}) {
  return new Response(
    JSON.stringify({
      urgency: "act_now",
      indiaDeadline: "2026-06-20",
      daysRemaining: 19,
      foreignRightsAvailable: true,
      recommendedAction: "File a provisional application before 20 June 2026.",
      caveats: ["Not legal advice. A registered patent agent must confirm dates."],
      ...overrides,
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

describe("Breadcrumbs", () => {
  it("renders a labelled trail with the current page unlinked", () => {
    render(
      <Breadcrumbs
        items={[
          { name: "Home", href: "/" },
          { name: "Case studies", href: "/case-studies" },
          { name: "Novartis", href: "/case-studies/novartis-section-3d" },
        ]}
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/", "/case-studies"]);
    expect(within(nav).getByText("Novartis")).toHaveAttribute("aria-current", "page");
  });

  it("emits BreadcrumbList structured data", () => {
    const { container } = render(
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "FAQ", href: "/faq" }]} />,
    );
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(JSON.parse(script!.textContent!)["@type"]).toBe("BreadcrumbList");
  });
});

describe("DeadlineChecker", () => {
  it("has a visible label on every field and one primary button", () => {
    render(<DeadlineChecker />);
    expect(screen.getByLabelText("What has been made public?")).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Check my deadline" })).toBeInTheDocument();
  });

  it("only asks for a date once something has been, or will be, disclosed", async () => {
    const user = userEvent.setup();
    render(<DeadlineChecker />);
    expect(screen.queryByLabelText(/when/i)).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("What has been made public?"), "journal_article");
    expect(screen.getByLabelText(/when was it, or when will it be/i)).toBeInTheDocument();
  });

  it("sends the request and shows the deadline with tabular figures", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(clockResponse());
    render(<DeadlineChecker />);

    await user.selectOptions(screen.getByLabelText("What has been made public?"), "journal_article");
    await user.type(screen.getByLabelText(/when was it, or when will it be/i), "2026-06-20");
    await user.click(screen.getByRole("button", { name: "Check my deadline" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/clock",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ disclosure: "journal_article", disclosure_date: "2026-06-20" }),
      }),
    );
    const result = await screen.findByRole("status");
    expect(within(result).getByText("Act now")).toBeInTheDocument();
    expect(within(result).getByText("20 June 2026")).toBeInTheDocument();
    expect(within(result).getByText("19 days")).toHaveClass("tabular-nums");
    expect(within(result).getByText(/not legal advice/i)).toBeInTheDocument();
  });

  it("shows a loading state while waiting and blocks double submits", async () => {
    const user = userEvent.setup();
    let resolve!: (r: Response) => void;
    vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise((r) => (resolve = r)));
    render(<DeadlineChecker />);

    await user.click(screen.getByRole("button", { name: "Check my deadline" }));
    const button = screen.getByRole("button", { name: /checking/i });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");

    await act(async () => resolve(clockResponse({ urgency: "safe" })));
    expect(await screen.findByText("You have time")).toBeInTheDocument();
  });

  it("shows a recoverable error and keeps what was entered", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "We couldn't work out your deadline just now. Try again in a minute." }), {
        status: 502,
      }),
    );
    render(<DeadlineChecker />);
    await user.selectOptions(screen.getByLabelText("What has been made public?"), "preprint");
    await user.click(screen.getByRole("button", { name: "Check my deadline" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/try again/i);
    expect(screen.getByLabelText("What has been made public?")).toHaveValue("preprint");
    expect(screen.getByRole("button", { name: "Check my deadline" })).toBeEnabled();
  });

  it("handles a network failure without crashing", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    render(<DeadlineChecker />);
    await user.click(screen.getByRole("button", { name: "Check my deadline" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/connection/i);
  });
});

describe("ReportCard", () => {
  it("shows the decision first and flips to the evidence", async () => {
    const user = userEvent.setup();
    render(<ReportCard />);
    const front = screen.getByTestId("report-front");
    const back = screen.getByTestId("report-back");
    expect(front).not.toHaveAttribute("inert");
    expect(back).toHaveAttribute("inert");

    await user.click(screen.getByRole("button", { name: "Show the evidence" }));
    expect(back).not.toHaveAttribute("inert");
    expect(front).toHaveAttribute("inert");
    expect(screen.getByRole("button", { name: "Show the decision" })).toBeInTheDocument();
  });

  it("uses monospace only for identifiers", () => {
    render(<ReportCard />);
    for (const el of document.querySelectorAll(".font-mono")) {
      // Patent numbers, InChIKeys and SMILES only.
      expect(el.textContent).toMatch(/^[A-Z]{2}\d|^[A-Z]{14}-|^[A-Za-z0-9()=#@+\-[\]\\/.]+$/);
    }
  });
});

describe("CylinderCarousel", () => {
  beforeEach(() => mockReducedMotion(false));

  it("moves between cases with buttons and arrow keys, and announces the position", async () => {
    const user = userEvent.setup();
    render(<CylinderCarousel items={CASES} />);
    const region = screen.getByRole("region", { name: /case studies/i });
    expect(region).toHaveAttribute("aria-roledescription", "carousel");
    expect(screen.getByText(`Case 1 of ${CASES.length}`)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next case" }));
    expect(screen.getByText(`Case 2 of ${CASES.length}`)).toBeInTheDocument();

    region.focus();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByText(`Case 1 of ${CASES.length}`)).toBeInTheDocument();

    await user.keyboard("{ArrowLeft}");
    expect(screen.getByText(`Case ${CASES.length} of ${CASES.length}`)).toBeInTheDocument();
  });

  it("hides inactive slides from assistive technology", () => {
    render(<CylinderCarousel items={CASES} />);
    const slides = screen.getAllByRole("group", { hidden: true });
    expect(slides.filter((s) => s.getAttribute("aria-hidden") !== "true")).toHaveLength(1);
  });

  it("becomes a plain list when the user prefers reduced motion", () => {
    mockReducedMotion(true);
    render(<CylinderCarousel items={CASES} />);
    expect(screen.queryByRole("button", { name: "Next case" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(CASES.length);
  });

  it("links every case to its own page", () => {
    mockReducedMotion(true);
    render(<CylinderCarousel items={CASES} />);
    for (const c of CASES) {
      expect(screen.getByRole("link", { name: new RegExp(c.title.slice(0, 20)) })).toHaveAttribute(
        "href",
        `/case-studies/${c.slug}`,
      );
    }
  });
});

describe("StickyMobileCta", () => {
  it("appears only after the hero leaves view and hides near the final CTA", () => {
    const callbacks: IntersectionObserverCallback[] = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(cb: IntersectionObserverCallback) {
          callbacks.push(cb);
        }
        observe() {}
        disconnect() {}
        unobserve() {}
        takeRecords() {
          return [];
        }
      },
    );
    document.body.innerHTML = '<div id="hero"></div><div id="final-cta"></div>';
    const hero = document.getElementById("hero")!;
    const finalCta = document.getElementById("final-cta")!;

    render(<StickyMobileCta />);
    const bar = screen.getByTestId("sticky-cta");
    expect(bar).toHaveAttribute("data-visible", "false");

    const fire = (target: Element, isIntersecting: boolean) =>
      act(() =>
        callbacks.forEach((cb) =>
          cb([{ target, isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver),
        ),
      );

    fire(hero, false);
    expect(bar).toHaveAttribute("data-visible", "true");
    fire(finalCta, true);
    expect(bar).toHaveAttribute("data-visible", "false");
    vi.unstubAllGlobals();
  });

  it("offers exactly one action", () => {
    render(<StickyMobileCta />);
    const bar = screen.getByTestId("sticky-cta");
    // Hidden until the hero scrolls away, so query hidden elements too.
    const links = within(bar).getAllByRole("link", { hidden: true });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/check");
  });
});

describe("ConsentBanner", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("asks before loading analytics and offers two equal choices", () => {
    render(<ConsentBanner gaId="G-TEST" />);
    expect(screen.getByRole("region", { name: /cookies/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept analytics" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument();
    expect(document.querySelector("[data-analytics]")).toBeNull();
  });

  it("loads analytics only after acceptance, and remembers", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<ConsentBanner gaId="G-TEST" />);
    await user.click(screen.getByRole("button", { name: "Accept analytics" }));
    expect(document.querySelector("[data-analytics]")).not.toBeNull();
    expect(screen.queryByRole("region", { name: /cookies/i })).not.toBeInTheDocument();
    unmount();

    render(<ConsentBanner gaId="G-TEST" />);
    expect(screen.queryByRole("region", { name: /cookies/i })).not.toBeInTheDocument();
  });

  it("never loads analytics after a decline", async () => {
    const user = userEvent.setup();
    render(<ConsentBanner gaId="G-TEST" />);
    await user.click(screen.getByRole("button", { name: "Decline" }));
    expect(document.querySelector("[data-analytics]")).toBeNull();
  });

  it("renders nothing when no measurement ID is configured", () => {
    const { container } = render(<ConsentBanner gaId={undefined} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("lets the visitor withdraw consent later from the cookie settings link", async () => {
    const user = userEvent.setup();
    render(
      <>
        <ConsentBanner gaId="G-TEST" />
        <CookieSettingsButton />
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Accept analytics" }));
    expect(document.querySelector("[data-analytics]")).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "Cookie settings" }));
    expect(screen.getByRole("region", { name: /cookies/i })).toBeInTheDocument();
    expect(document.querySelector("[data-analytics]")).toBeNull();
    expect(window.localStorage.getItem("sanjeevani-analytics-consent")).toBeNull();
  });

  it("still works when storage is blocked", async () => {
    const user = userEvent.setup();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    render(<ConsentBanner gaId="G-TEST" />);
    await user.click(screen.getByRole("button", { name: "Decline" }));
    expect(screen.queryByRole("region", { name: /cookies/i })).not.toBeInTheDocument();
  });
});

describe("MobileMenu", () => {
  it("opens, closes with Escape, and returns focus to the toggle", async () => {
    const user = userEvent.setup();
    render(<MobileMenu />);
    const toggle = screen.getByRole("button", { name: "Open menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await user.click(toggle);
    expect(screen.getByRole("button", { name: "Close menu" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("navigation", { name: "Mobile" })).toBeVisible();

    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveFocus();
  });

  it("contains no emoji", async () => {
    const user = userEvent.setup();
    render(<MobileMenu />);
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const text = screen.getByRole("navigation", { name: "Mobile" }).textContent ?? "";
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe("CursorReveal", () => {
  it("offers a keyboard toggle that reveals what the check extracts", async () => {
    const user = userEvent.setup();
    render(<CursorReveal />);
    const toggle = screen.getByRole("button", { name: "Show what it extracts" });
    const layer = screen.getByTestId("reveal-layer");
    expect(layer).toHaveAttribute("data-revealed", "false");

    await user.click(toggle);
    expect(layer).toHaveAttribute("data-revealed", "true");
    expect(screen.getByRole("button", { name: "Show the manuscript" })).toBeInTheDocument();
  });
});

describe("PilotForm", () => {
  it("labels every field and posts to the pilot endpoint without JavaScript", () => {
    render(<PilotForm />);
    const form = screen.getByRole("form", { name: "Join the pilot" });
    expect(form).toHaveAttribute("action", "/api/pilot");
    expect(form).toHaveAttribute("method", "post");
    for (const label of ["Your name", "Work email", "Institution", "Your role"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
  });

  it("validates on blur, not while typing, and clears the error as soon as it's fixed", async () => {
    const user = userEvent.setup();
    render(<PilotForm />);
    const email = screen.getByLabelText("Work email");

    await user.type(email, "a.rao");
    expect(screen.queryByText(/enter an email/i)).not.toBeInTheDocument();

    await user.tab();
    expect(screen.getByText(/enter an email/i)).toBeInTheDocument();
    expect(email).toHaveAttribute("aria-invalid", "true");

    await user.click(email);
    await user.type(email, "@university.ac.in");
    expect(screen.queryByText(/enter an email/i)).not.toBeInTheDocument();
  });

  it("shows a server-side error passed back in the URL", () => {
    render(<PilotForm error="delivery" />);
    expect(screen.getByRole("alert")).toHaveTextContent(/didn't reach us/i);
  });

  it("hides the honeypot from people and assistive technology", () => {
    const { container } = render(<PilotForm />);
    const trap = container.querySelector('input[name="website"]')!;
    expect(trap).toHaveAttribute("tabindex", "-1");
    expect(trap.closest("[aria-hidden='true']")).not.toBeNull();
  });
});
