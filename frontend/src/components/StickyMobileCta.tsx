"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * One action, pinned to the bottom on phones. It appears once the hero's
 * own button has scrolled away and steps aside when the page end CTA is on
 * screen, so there is never more than one primary button in view.
 */
export function StickyMobileCta() {
  const [heroVisible, setHeroVisible] = useState(true);
  const [finalVisible, setFinalVisible] = useState(false);

  useEffect(() => {
    const hero = document.getElementById("hero");
    const finalCta = document.getElementById("final-cta");
    if (!hero && !finalCta) return;

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === hero) setHeroVisible(entry.isIntersecting);
        if (entry.target === finalCta) setFinalVisible(entry.isIntersecting);
      }
    });
    if (hero) observer.observe(hero);
    if (finalCta) observer.observe(finalCta);
    return () => observer.disconnect();
  }, []);

  const visible = !heroVisible && !finalVisible;

  return (
    <div
      data-testid="sticky-cta"
      data-visible={visible}
      aria-hidden={!visible}
      inert={!visible || undefined}
      className="sticky-cta fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-cream-raised/95 px-4 pt-3 backdrop-blur-md md:hidden"
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
    >
      <Link href="/check" className="btn-primary w-full">
        Check my deadline
      </Link>
    </div>
  );
}
