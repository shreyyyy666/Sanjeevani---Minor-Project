"use client";

import { Fragment, useEffect, useRef, useState } from "react";

/**
 * The tagline moment (SKILL.md B11). Words start at 30% and turn full ink one
 * at a time as each crosses a trigger line at 60% of the viewport. Words stay
 * lit on scroll back. Reduced motion shows the final state (handled in CSS).
 *
 * `lines` sets meaningful line breaks; otherwise the text flows.
 */
export function TaglineReveal({ text, lines }: { text: string; lines?: string[] }) {
  const rows = lines ?? [text];
  const [active, setActive] = useState<Set<number>>(() => new Set());
  // Words that cross the trigger line in the same frame (one visual line)
  // light 60ms apart, so a line never flips at once (motion audit, 11).
  const [delays, setDelays] = useState<Map<number, number>>(() => new Map());
  const refs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    if (typeof window.IntersectionObserver !== "function") {
      setActive(new Set(refs.current.map((_, i) => i)));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const lit: number[] = [];
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.index);
          lit.push(index);
          observer.unobserve(entry.target);
        }
        if (!lit.length) return;
        lit.sort((a, b) => a - b);
        setDelays((prev) => {
          const next = new Map(prev);
          lit.forEach((index, k) => next.set(index, k * 60));
          return next;
        });
        setActive((prev) => new Set([...prev, ...lit]));
      },
      { rootMargin: "0px 0px -40% 0px" },
    );
    for (const el of refs.current) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Word indices computed up front: render must not mutate a counter.
  const split = rows.map((row) => row.split(/\s+/));
  const indexed = split.map((words, r) => {
    const start = split.slice(0, r).reduce((n, prev) => n + prev.length, 0);
    return { row: rows[r], words: words.map((word, w) => ({ word, i: start + w })) };
  });

  return (
    <h2 aria-label={text} className="heading-3 max-w-[680px] md:heading-2 lg:heading-1">
      {indexed.map(({ row, words }, r) => (
        <Fragment key={row}>
          {r > 0 && <br />}
          {words.map(({ word, i }) => {
            return (
              <Fragment key={`${word}-${i}`}>
                <span
                  ref={(el) => {
                    refs.current[i] = el;
                  }}
                  data-testid="tagline-word"
                  data-index={i}
                  data-active={active.has(i)}
                  style={{ transitionDelay: `${delays.get(i) ?? 0}ms` }}
                  aria-hidden="true"
                  className="tagline-word"
                >
                  {word}
                </span>{" "}
              </Fragment>
            );
          })}
        </Fragment>
      ))}
    </h2>
  );
}
