/**
 * Behaviour required by SKILL.md: tagline reveal (B11), section reveals and
 * navigation (B7), loading skeletons (B9), and ship requirements (B10).
 */
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DeadlineChecker } from "@/components/DeadlineChecker";
import { MobileMenu } from "@/components/MobileMenu";
import { NavLinks } from "@/components/NavLinks";
import { Reveal } from "@/components/Reveal";
import { TaglineReveal } from "@/components/TaglineReveal";
import { PAGES } from "@/lib/site";

vi.mock("next/navigation", () => ({ usePathname: () => "/faq" }));

type Entry = Partial<IntersectionObserverEntry> & { target: Element };
let observers: { cb: IntersectionObserverCallback; targets: Element[] }[] = [];

function installObserver() {
  observers = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      targets: Element[] = [];
      constructor(cb: IntersectionObserverCallback) {
        observers.push({ cb, targets: this.targets });
      }
      observe(el: Element) {
        this.targets.push(el);
      }
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    },
  );
}

function intersect(target: Element, isIntersecting = true) {
  act(() => {
    for (const o of observers) {
      if (o.targets.includes(target)) {
        o.cb([{ target, isIntersecting } as Entry as IntersectionObserverEntry], {} as IntersectionObserver);
      }
    }
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("TaglineReveal", () => {
  it("renders every word muted, then activates them one at a time in reading order", () => {
    installObserver();
    render(<TaglineReveal text="File first. Publish second. Keep every option." />);
    const words = screen.getAllByTestId("tagline-word");
    expect(words.map((w) => w.textContent)).toEqual([
      "File",
      "first.",
      "Publish",
      "second.",
      "Keep",
      "every",
      "option.",
    ]);
    expect(words.every((w) => w.dataset.active === "false")).toBe(true);

    intersect(words[0]);
    expect(words[0]).toHaveAttribute("data-active", "true");
    expect(words[1]).toHaveAttribute("data-active", "false");

    intersect(words[1]);
    expect(words[1]).toHaveAttribute("data-active", "true");
  });

  it("does not deactivate words when scrolling back up", () => {
    installObserver();
    render(<TaglineReveal text="File first. Publish second." />);
    const [first] = screen.getAllByTestId("tagline-word");
    intersect(first, true);
    intersect(first, false);
    expect(first).toHaveAttribute("data-active", "true");
  });

  it("reads as one sentence to screen readers", () => {
    installObserver();
    render(<TaglineReveal text="File first. Publish second." />);
    expect(screen.getByRole("heading", { level: 2 })).toHaveAccessibleName("File first. Publish second.");
  });

  it("is at least two lines of copy", () => {
    installObserver();
    render(<TaglineReveal text="File first. Publish second." lines={["File first.", "Publish second."]} />);
    expect(screen.getByRole("heading").querySelectorAll("br").length).toBeGreaterThanOrEqual(1);
  });
});

describe("Reveal", () => {
  it("shows a section once it enters view, and keeps it shown", () => {
    installObserver();
    render(
      <Reveal>
        <p>Section body</p>
      </Reveal>,
    );
    const wrapper = screen.getByText("Section body").parentElement!;
    expect(wrapper).toHaveAttribute("data-shown", "false");
    intersect(wrapper, true);
    expect(wrapper).toHaveAttribute("data-shown", "true");
    intersect(wrapper, false);
    expect(wrapper).toHaveAttribute("data-shown", "true");
  });

  it("renders shown when IntersectionObserver is unavailable", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    render(
      <Reveal>
        <p>Fallback body</p>
      </Reveal>,
    );
    expect(screen.getByText("Fallback body").parentElement).toHaveAttribute("data-shown", "true");
  });
});

describe("NavLinks", () => {
  it("marks the current page", () => {
    render(<NavLinks />);
    expect(screen.getByRole("link", { name: PAGES.faq.label })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: PAGES.howItWorks.label })).not.toHaveAttribute("aria-current");
  });
});

describe("MobileMenu", () => {
  it("opens as a full height panel and staggers links within 400ms", async () => {
    const user = userEvent.setup();
    render(<MobileMenu />);
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const panel = screen.getByTestId("mobile-panel");
    expect(panel).toHaveAttribute("data-open", "true");
    expect(panel.className).toMatch(/h-dvh|min-h-dvh|inset-0/);

    const links = within(panel).getAllByRole("link");
    const delays = links.map((l) => parseInt(l.style.transitionDelay, 10));
    expect(delays[0]).toBe(0);
    expect(delays[1] - delays[0]).toBe(60);
    expect(Math.max(...delays)).toBeLessThanOrEqual(400);
  });
});

describe("DeadlineChecker loading state", () => {
  it("shows a skeleton shaped like the result, not a spinner", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
    render(<DeadlineChecker />);
    await user.click(screen.getByRole("button", { name: "Check my deadline" }));
    expect(screen.getByTestId("result-skeleton")).toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).toBeNull();
  });
});

describe("ship requirements", () => {
  it("has a terms page alongside the privacy policy", () => {
    expect(PAGES.terms.path).toBe("/terms");
    expect(PAGES.privacy.path).toBe("/privacy");
  });
});
