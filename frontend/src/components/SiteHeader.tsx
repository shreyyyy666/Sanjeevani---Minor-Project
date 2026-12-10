import Link from "next/link";
import { Suspense } from "react";

import { MobileMenu } from "@/components/MobileMenu";
import { NavLinks } from "@/components/NavLinks";
import { SITE } from "@/lib/site";

/**
 * A compact bar that floats off the top edge (SKILL.md B7): translucent
 * surface over a background blur, sized to its content. No emoji, no
 * icons, no second button.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 px-4 pt-3 md:pt-4">
      <div className="mx-auto flex w-fit max-w-full items-center gap-6 rounded-2xl border border-rule bg-cream-raised/80 py-2 pl-4 pr-2 backdrop-blur-md">
        <Link href="/" className="heading-6 text-teal no-underline">
          {SITE.name}
        </Link>
        <nav aria-label="Main" className="hidden md:block">
          {/* NavLinks marks the current page, which is URL data. */}
          <Suspense fallback={<div className="h-9" />}>
            <NavLinks />
          </Suspense>
        </nav>
        <Suspense fallback={<div className="size-11 md:hidden" />}>
          <MobileMenu />
        </Suspense>
      </div>
    </header>
  );
}
