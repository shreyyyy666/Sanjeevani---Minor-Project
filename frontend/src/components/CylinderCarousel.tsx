"use client";

import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import Link from "next/link";
import { useState, type KeyboardEvent } from "react";

import type { CaseStudy } from "@/lib/cases";
import { usePrefersReducedMotion } from "@/lib/hooks";

/**
 * Case studies as one rotating cylinder, driven by buttons and arrow keys,
 * never autoplay. A plain list under reduced motion and below 1024px, so
 * the carousel is an enhancement and never the only way in.
 */
export function CylinderCarousel({ items }: { items: CaseStudy[] }) {
  const reduce = usePrefersReducedMotion();
  // An unbounded turn counter, so wrapping from the first case to the last
  // turns one step back instead of spinning the long way (motion audit, 7).
  const [turn, setTurn] = useState(0);
  const count = items.length;
  const index = ((turn % count) + count) % count;

  if (reduce) return <CaseList items={items} />;

  const step = 360 / count;
  // Faces just meet when r = (width / 2) / tan(π / n); card width is 28rem.
  const radius = `calc(14rem / ${Math.tan(Math.PI / count).toFixed(4)})`;
  const go = (delta: number) => setTurn((t) => t + delta);

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
    }
  }

  const control =
    "button-sm inline-flex items-center gap-2 rounded-lg border border-rule px-3 py-2 text-teal transition-colors duration-300 ease-base hover:bg-cream-raised-2";

  return (
    <>
      <section
        role="region"
        aria-roledescription="carousel"
        aria-label="Case studies"
        tabIndex={0}
        onKeyDown={onKeyDown}
        className="hidden gap-6 lg:grid"
      >
        <div className="cylinder mx-auto h-[22rem] w-[28rem]">
          <div
            className="cylinder-track h-full w-full"
            style={{ transform: `translateZ(calc(-1 * ${radius})) rotateY(${-turn * step}deg)` }}
          >
            {items.map((item, i) => (
              <div
                key={item.slug}
                role="group"
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${count}`}
                aria-hidden={i !== index}
                inert={i !== index || undefined}
                className="cylinder-face"
                style={{ transform: `rotateY(${i * step}deg) translateZ(${radius})` }}
              >
                <CaseCard item={item} />
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-center gap-6">
          <button type="button" onClick={() => go(-1)} className={control} aria-label="Previous case">
            <CaretLeft size={16} aria-hidden="true" />
            Previous
          </button>
          <p aria-live="polite" className="caption-1 tabular-nums">
            Case {index + 1} of {count}
          </p>
          <button type="button" onClick={() => go(1)} className={control} aria-label="Next case">
            Next
            <CaretRight size={16} aria-hidden="true" />
          </button>
        </div>
      </section>

      <div className="lg:hidden">
        <CaseList items={items} />
      </div>
    </>
  );
}

function CaseList({ items }: { items: CaseStudy[] }) {
  return (
    <ul className="grid gap-6 md:grid-cols-2">
      {items.map((item) => (
        <li key={item.slug}>
          <CaseCard item={item} />
        </li>
      ))}
    </ul>
  );
}

/** One case: its label, the one number worth reading, the title and what was found. */
export function CaseCard({ item }: { item: CaseStudy }) {
  return (
    <article className="card grid h-full content-start gap-3">
      <p className="caption-1">{item.label}</p>
      <div className="grid gap-1">
        <p className="heading-3 tabular-nums text-teal">{item.figure.value}</p>
        <p className="caption-2">{item.figure.caption}</p>
      </div>
      <h3 className="title-1">
        <Link href={`/case-studies/${item.slug}`} className="text-teal">
          {item.title}
        </Link>
      </h3>
      <p className="body-6">{item.finding}</p>
    </article>
  );
}
