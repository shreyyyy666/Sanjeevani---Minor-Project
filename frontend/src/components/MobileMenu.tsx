"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { Arrow } from "@/components/canopy/CanopyArt";
import { useTheme } from "@/components/canopy/ThemeProvider";
import { NAV, PAGES, type PageKey } from "@/lib/site";

const ITEMS: PageKey[] = Array.from(new Set([...NAV, "check", "pilot"]));
const STEP_MS = 60;
const DURATION_MS = 200;
const MAX_DELAY_MS = 400 - DURATION_MS;

const emptySubscribe = () => () => {};

/**
 * Full-height mobile menu drawer portalled to <body> so the header's
 * backdrop-filter cannot trap fixed children, with staggered entrance and
 * focus return on Escape.
 */
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname() ?? "";
  const { setMenuOpen } = useTheme();

  useEffect(() => {
    setMenuOpen(open);
    return () => setMenuOpen(false);
  }, [open, setMenuOpen]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
      if (event.key === "Tab" && panelRef.current) {
        const focusables = Array.from(panelRef.current.querySelectorAll("a,button")) as HTMLElement[];
        if (!focusables.length) return;
        if (event.shiftKey && document.activeElement === focusables[0]) {
          event.preventDefault();
          focusables[focusables.length - 1].focus();
        } else if (!event.shiftKey && document.activeElement === focusables[focusables.length - 1]) {
          event.preventDefault();
          focusables[0].focus();
        }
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
      ref={panelRef}
      data-testid="mobile-panel"
      data-open={open}
      inert={!open || undefined}
      className="ovs-sheet inset-0 h-dvh lg:hidden"
    >
      <nav id="mobile-nav" aria-label="Mobile">
        <ul className="grid gap-3">
          {ITEMS.map((key, i) => {
            const page = PAGES[key];
            const current = pathname === page.path || pathname.startsWith(`${page.path}/`);
            return (
              <li key={key}>
                <Link
                  href={page.path}
                  aria-current={current ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className="menu-link ovs-sheet-link py-2"
                  style={{
                    transitionDelay: `${Math.min(i * STEP_MS, MAX_DELAY_MS)}ms`,
                    transitionDuration: `${DURATION_MS}ms`,
                  }}
                >
                  <span aria-hidden="true">0{i + 1}</span>
                  {page.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-8">
        <Link
          href="/workspace/new"
          onClick={() => setOpen(false)}
          className="menu-link ovs-btn ovs-btn-dark"
          style={{
            transitionDelay: `${MAX_DELAY_MS}ms`,
            transitionDuration: `${DURATION_MS}ms`,
          }}
        >
          <span>Open workspace</span>
          <Arrow />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="lg:hidden">
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((o) => !o)}
        className="ovs-icon-btn relative z-50"
      >
        <span className="icon-swap" aria-hidden="true">
          <svg data-active={!open} className="ovs-svg" viewBox="0 0 24 24" width={20} height={20}>
            <path d="M4 8h16M4 16h16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
          <svg data-active={open} className="ovs-svg" viewBox="0 0 24 24" width={20} height={20}>
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        </span>
      </button>
      {mounted && createPortal(panel, document.body)}
    </div>
  );
}
