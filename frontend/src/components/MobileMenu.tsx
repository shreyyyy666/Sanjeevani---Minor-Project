"use client";

import { List, X } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { NAV, PAGES, type PageKey } from "@/lib/site";

const ITEMS: PageKey[] = [...NAV, "check"];
const STEP_MS = 60;
const DURATION_MS = 200;
// SKILL.md B7: the whole sequence ends within 400ms, so the last delay is
// capped at 400 − duration.
const MAX_DELAY_MS = 400 - DURATION_MS;

/**
 * Full height menu panel for small screens (SKILL.md B7).
 *
 * The panel is portalled to <body>: the floating header uses
 * backdrop-filter, which makes it the containing block for fixed children,
 * so a panel rendered inside it was trapped in the pill (motion audit, 9).
 */
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname() ?? "";

  useEffect(() => {
    // Portals need document.body, which only exists on the client.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const panel = (
    <div
      data-testid="mobile-panel"
      data-open={open}
      inert={!open || undefined}
      className={`fixed inset-0 z-40 h-dvh bg-cream/95 px-6 pt-24 backdrop-blur-xl transition-opacity duration-300 ease-base md:hidden ${
        open ? "visible opacity-100" : "invisible opacity-0"
      }`}
    >
      <nav id="mobile-nav" aria-label="Mobile">
        <ul className="grid gap-2">
          {ITEMS.map((key, i) => {
            const page = PAGES[key];
            const current = pathname === page.path || pathname.startsWith(`${page.path}/`);
            return (
              <li key={key}>
                <Link
                  href={page.path}
                  aria-current={current ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={`menu-link heading-4 block py-2 text-teal ${
                    current ? "underline decoration-pink decoration-2 underline-offset-8" : "no-underline"
                  }`}
                  style={{
                    transitionDelay: `${Math.min(i * STEP_MS, MAX_DELAY_MS)}ms`,
                    transitionDuration: `${DURATION_MS}ms`,
                  }}
                >
                  {page.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );

  return (
    <div className="md:hidden">
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((o) => !o)}
        className="relative z-50 grid size-11 place-items-center rounded-lg text-teal transition-colors duration-300 ease-base hover:bg-cream-raised-2"
      >
        <span className="icon-swap" aria-hidden="true">
          <List data-active={!open} size={22} weight="regular" />
          <X data-active={open} size={22} weight="regular" />
        </span>
      </button>
      {mounted && createPortal(panel, document.body)}
    </div>
  );
}
