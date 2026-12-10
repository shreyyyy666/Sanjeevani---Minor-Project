/**
 * Regression tests for the Overstory Canopy UI overhaul and core accessibility
 * and motion behaviours.
 */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CursorReveal } from "@/components/CursorReveal";
import { CylinderCarousel } from "@/components/CylinderCarousel";
import { DeadlineChecker } from "@/components/DeadlineChecker";
import { MobileMenu } from "@/components/MobileMenu";
import { NavLinks } from "@/components/NavLinks";
import { ReportCard } from "@/components/ReportCard";
import { TaglineReveal } from "@/components/TaglineReveal";
import { CASES } from "@/lib/cases";

vi.mock("next/navigation", () => ({ usePathname: () => "/faq" }));

const SRC = join(__dirname, "..");
const read = (p: string) => readFileSync(join(SRC, p), "utf8");

function reducedMotion(reduce: boolean) {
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

afterEach(() => vi.unstubAllGlobals());

describe("Overstory Canopy landing storyboard", () => {
  it("renders every storyboard section on the home landing component", () => {
    const landing = read("components/canopy/OverstoryLanding.tsx");
    for (const cls of [
      "ovs-hero",
      "ovs-manifesto",
      "ovs-services",
      "ovs-work",
      "ovs-process",
      "ovs-shade",
      "ovs-pricing",
      "ovs-faq",
      "ovs-fin",
    ]) {
      expect(landing, cls).toContain(cls);
    }
  });

  it("includes plain hero and finale headline and GrowingTree process stage", () => {
    const landing = read("components/canopy/OverstoryLanding.tsx");
    expect(landing).not.toContain("<WordMorph");
    expect(landing).toContain("<GrowingTree");
    expect(landing).toContain("PLANT TO PAPER");
    expect(landing).toContain("GENERIC TO GENOMICS");
  });
});

describe("ReportCard", () => {
  it("has no redundant labels or arbitrary shadows", () => {
    render(<ReportCard />);
    expect(screen.queryByText("File first")).not.toBeInTheDocument();
    expect(screen.queryByText("Recommendation")).not.toBeInTheDocument();
    expect(read("components/ReportCard.tsx")).not.toMatch(/shadow-\[/);
  });
});

describe("MobileMenu", () => {
  it("renders the panel into document.body so the blurred header can't trap it", async () => {
    const user = userEvent.setup();
    render(
      <div style={{ backdropFilter: "blur(4px)" }}>
        <MobileMenu />
      </div>,
    );
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    expect(screen.getByTestId("mobile-panel").parentElement).toBe(document.body);
  });

  it("finishes the link entrance within 400ms", async () => {
    const user = userEvent.setup();
    render(<MobileMenu />);
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const links = within(screen.getByTestId("mobile-panel")).getAllByRole("link");
    const ends = links.map((l) => parseInt(l.style.transitionDelay, 10) + parseInt(l.style.transitionDuration, 10));
    expect(Math.max(...ends)).toBeLessThanOrEqual(400);
    expect(Math.min(...links.map((l) => parseInt(l.style.transitionDuration, 10)))).toBeGreaterThanOrEqual(200);
  });

  it("marks the current page", async () => {
    const user = userEvent.setup();
    render(<MobileMenu />);
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    expect(within(screen.getByTestId("mobile-panel")).getByRole("link", { name: "FAQ" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

describe("NavLinks", () => {
  it("marks the current page more strongly than hover", () => {
    render(<NavLinks />);
    const current = screen.getByRole("link", { name: "FAQ" });
    expect(current).toHaveAttribute("aria-current", "page");
    expect(current).toHaveAttribute("data-on", "");
    expect(current.className).toMatch(/underline/);
    expect(screen.getByRole("link", { name: "How it works" })).not.toHaveAttribute("data-on");
  });
});

describe("TaglineReveal", () => {
  it("staggers words that cross the trigger line together, so a line never flips at once", () => {
    const callbacks: IntersectionObserverCallback[] = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(cb: IntersectionObserverCallback) {
          callbacks.push(cb);
        }
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return [];
        }
      },
    );
    render(<TaglineReveal text="File first. Publish second." />);
    const words = screen.getAllByTestId("tagline-word");
    act(() =>
      callbacks[0](
        words.slice(0, 3).map((target) => ({ target, isIntersecting: true }) as unknown as IntersectionObserverEntry),
        {} as IntersectionObserver,
      ),
    );
    expect(words.slice(0, 3).map((w) => w.style.transitionDelay)).toEqual(["0ms", "60ms", "120ms"]);
  });
});

describe("DeadlineChecker", () => {
  it("shows a skeleton the same shape as the result", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
    render(<DeadlineChecker />);
    await user.click(screen.getByRole("button", { name: "Check my deadline" }));
    expect(screen.getByTestId("result-skeleton").querySelectorAll(".skeleton").length).toBeGreaterThanOrEqual(7);
  });

  it("doesn't blame the user's connection when the server answered with an error", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("Bad gateway", { status: 502 }));
    render(<DeadlineChecker />);
    await user.click(screen.getByRole("button", { name: "Check my deadline" }));
    const alert = await screen.findByRole("alert");
    expect(alert).not.toHaveTextContent(/connection/i);
    expect(alert).toHaveTextContent(/try again/i);
  });
});

describe("CylinderCarousel", () => {
  beforeEach(() => reducedMotion(false));

  it("wraps the short way: previous from the first case turns +90°, not −270°", async () => {
    reducedMotion(false);
    const user = userEvent.setup();
    const { container } = render(<CylinderCarousel items={CASES} />);
    await user.click(screen.getByRole("button", { name: "Previous case" }));
    const track = container.querySelector(".cylinder-track") as HTMLElement;
    expect(track.style.transform).toMatch(/rotateY\(90deg\)/);
    expect(screen.getByText(`Case ${CASES.length} of ${CASES.length}`)).toBeInTheDocument();
  });

  it("every card figure says something real, not a bare year", () => {
    for (const c of CASES) expect(c.figure.caption).not.toMatch(/\byear\b/i);
  });
});

describe("reduced motion", () => {
  it("cursor reveal stops tracking the pointer", () => {
    reducedMotion(true);
    render(<CursorReveal />);
    const layer = screen.getByTestId("reveal-layer");
    fireEvent.pointerMove(layer, { pointerType: "mouse", clientX: 50, clientY: 50 });
    expect(layer.style.getPropertyValue("--reveal-r")).toBe("");
  });

  it("CSS turns off transforms and blur for every effect", () => {
    const css = read("app/globals.css");
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    for (const selector of [".reveal-under", ".icon-swap", ".btn-primary", ".faq-icon", ".ovs-sway", ".ovs-plan-ring"]) {
      expect(block, selector).toContain(selector);
    }
  });
});

describe("band colour rule", () => {
  it("never overrides button text colours inside dark forest bands", () => {
    const css = read("app/globals.css");
    const rule = css.slice(css.indexOf(".band-forest a:not("));
    expect(rule.slice(0, rule.indexOf("{"))).toMatch(/a:not\(\.btn-primary\):not\(\.ovs-btn\)/);
  });
});
