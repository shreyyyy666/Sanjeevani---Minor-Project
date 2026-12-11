"use client";

import Link from "next/link";
import { Suspense } from "react";

import { Arrow, BrandMark, Magnet } from "@/components/canopy/CanopyArt";
import { useTheme } from "@/components/canopy/ThemeProvider";
import { MobileMenu } from "@/components/MobileMenu";
import { NavLinks } from "@/components/NavLinks";
import { SITE } from "@/lib/site";

/**
 * Floating Overstory pill navigation bar: transparent over the hero canopy at y=0,
 * frosted glass once scrolled or on inner pages, hiding on scroll down and
 * reappearing on scroll up. Includes the daylight/dusk toggle and magnetic CTA.
 */
export function SiteHeader() {
  const { scheme, toggleScheme } = useTheme();

  return (
    <header className="ovs-nav">
      <div className="ovs-nav-in">
        <Link href="/" className="ovs-brand no-underline">
          <BrandMark />
          <span>{SITE.name}</span>
        </Link>

        <nav aria-label="Main" className="ovs-links hidden lg:flex">
          <Suspense fallback={<div className="h-9 w-72" />}>
            <NavLinks />
          </Suspense>
        </nav>

        <div className="ovs-nav-end">
          <button
            type="button"
            className="ovs-icon-btn"
            onClick={toggleScheme}
            aria-label={scheme === "dark" ? "Switch to daylight" : "Switch to dusk"}
            title={scheme === "dark" ? "Switch to daylight" : "Switch to dusk"}
          >
            <svg className="ovs-svg" viewBox="0 0 24 24" aria-hidden="true">
              {scheme === "dark" ? (
                <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
                  <circle cx="12" cy="12" r="4.2" />
                  <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
                </g>
              ) : (
                <path
                  d="M20 14.6A8.4 8.4 0 0 1 9.4 4a8.4 8.4 0 1 0 10.6 10.6z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
              )}
            </svg>
          </button>

          <Magnet href="/workspace/new" className="ovs-btn ovs-btn-dark ovs-nav-cta hidden sm:inline-flex">
            <span>Open workspace</span>
            <Arrow />
          </Magnet>

          <Suspense fallback={<div className="size-10 lg:hidden" />}>
            <MobileMenu />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
