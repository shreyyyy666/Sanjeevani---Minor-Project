"use client";

import { useRef, useState, type PointerEvent } from "react";

import { usePrefersReducedMotion } from "@/lib/hooks";

/**
 * "What it reads." A manuscript excerpt; move the pointer over it and the
 * layer underneath shows what the check extracts. The toggle gives the same
 * result to keyboard, touch and reduced motion users.
 *
 * Chemical names inside the excerpt are quoted data and keep their hyphens.
 */
export function CursorReveal() {
  const [revealed, setRevealed] = useState(false);
  const [tracking, setTracking] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  // Under reduced motion the lens doesn't follow the pointer; the toggle does the work.
  const reduce = usePrefersReducedMotion();

  function setVars(x: string, y: string, r: string) {
    const el = frame.current;
    if (!el) return;
    el.style.setProperty("--reveal-x", x);
    el.style.setProperty("--reveal-y", y);
    el.style.setProperty("--reveal-r", r);
  }

  function onMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || revealed || reduce) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setVars(`${event.clientX - rect.left}px`, `${event.clientY - rect.top}px`, "128px");
  }

  return (
    <div className="grid gap-4">
      <div
        ref={frame}
        data-testid="reveal-layer"
        data-revealed={revealed}
        onPointerEnter={(e) => e.pointerType === "mouse" && setTracking(true)}
        onPointerMove={onMove}
        onPointerLeave={() => {
          setTracking(false);
          setVars("50%", "50%", "0px");
        }}
        className="relative overflow-hidden rounded-2xl border border-rule"
      >
        <blockquote className="grid gap-3 bg-cream-raised-2 p-6 md:p-8" aria-hidden={revealed}>
          <p className="heading-6">2.3 Synthesis of 7b</p>
          <p className="body-3">
            {"A solution of 4-chloroquinazoline (3a, 0.50 g) and 3-ethynylaniline (0.39 g) in isopropanol was heated at reflux for 6 h. The precipitate was collected by filtration to afford 7b as a white solid (78%). Compound 7b inhibited EGFR with an IC50 of 12 nM. This work will be submitted on 15 January 2027."}
          </p>
        </blockquote>

        <div
          className="reveal-under band-teal absolute inset-0 grid content-start gap-3 p-6 md:p-8"
          data-tracking={tracking && !revealed}
          aria-hidden={!revealed}
        >
          <p className="heading-6">What the check extracts</p>
          <dl className="body-6 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dt className="body-4">Target</dt>
            <dd>
              7b <span className="font-mono">C#Cc1cccc(Nc2ncnc3ccccc23)c1</span>
            </dd>
            <dt className="body-4">Route</dt>
            <dd>One step: substitution of 3a with the aniline at reflux, 78%</dd>
            <dt className="body-4">Disclosure</dt>
            <dd className="tabular-nums">Journal submission on 15 January 2027</dd>
            <dt className="body-4">Flag</dt>
            <dd>
              This anilinoquinazoline core is the one erlotinib is built on. Expect it in existing patent claims, so
              novelty will turn on the substituents or on the route.
            </dd>
          </dl>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setRevealed((r) => !r)}
        className="button-sm justify-self-start rounded-lg px-3 py-2 text-teal underline transition-colors duration-300 ease-base hover:bg-cream-raised-2"
      >
        {revealed ? "Show the manuscript" : "Show what it extracts"}
      </button>
    </div>
  );
}
