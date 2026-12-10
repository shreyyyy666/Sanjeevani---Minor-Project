"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Rises 32px and fades in once, when it enters view (SKILL.md B7).
 * Never replays on scroll back up. Without IntersectionObserver it renders
 * shown, so content is never stuck invisible.
 */
export function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [supported] = useState(() => typeof window === "undefined" || typeof window.IntersectionObserver === "function");
  const [shown, setShown] = useState(!supported);

  useEffect(() => {
    const el = ref.current;
    if (!el || !supported) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [supported]);

  return (
    <div ref={ref} data-shown={shown} className={`reveal ${className}`}>
      {children}
    </div>
  );
}
