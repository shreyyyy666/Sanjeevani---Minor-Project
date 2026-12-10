"use client";

import { ArrowsClockwise } from "@phosphor-icons/react";
import { useState } from "react";

/**
 * The product, shown large: a sample report that flips to show its evidence.
 * This is the one thing on the page worth looking at. The content is a
 * sample and says so; no real patent numbers are invented.
 */
export function ReportCard() {
  const [flipped, setFlipped] = useState(false);

  return (
    <figure className="grid gap-3">
      <div className="flip" data-flipped={flipped}>
        <div className="flip-inner">
          <section
            data-testid="report-front"
            className="flip-face flip-front card grid content-start gap-6"
            aria-label="Sample report: decision"
            inert={flipped || undefined}
          >
            <p className="caption-1">Sample report for an illustrative compound</p>
            <p className="heading-4 text-teal md:heading-3">File a provisional before you submit the paper</p>

            <dl className="rule-top grid grid-cols-2 gap-x-6 gap-y-6 pt-6">
              <div className="grid gap-1">
                <dt className="caption-2">File by</dt>
                <dd className="heading-5 tabular-nums text-teal md:heading-4">15 January 2027</dd>
              </div>
              <div className="grid gap-1">
                <dt className="caption-2">Days left</dt>
                <dd className="heading-5 tabular-nums text-teal md:heading-4">36</dd>
              </div>
              <div className="grid gap-1">
                <dt className="caption-2">Compound</dt>
                <dd className="body-1">No exact match found</dd>
              </div>
              <div className="grid gap-1">
                <dt className="caption-2">Foreign rights</dt>
                <dd className="body-1">Still possible</dd>
              </div>
            </dl>
          </section>

          <section
            data-testid="report-back"
            className="flip-face flip-back card grid content-start gap-6"
            aria-label="Sample report: evidence"
            inert={!flipped || undefined}
          >
            <p className="caption-1">The evidence behind it</p>

            <div className="grid gap-3">
              <h3 className="heading-6">Closest prior art</h3>
              <ul className="grid gap-3">
                <li className="grid gap-1">
                  <span className="body-1">A granted patent with a generic claim</span>
                  <span className="body-6">The core matches. Your group at R2 is outside the claim&apos;s list.</span>
                </li>
                <li className="grid gap-1">
                  <span className="body-1">A 2019 journal article</span>
                  <span className="body-6">Same scaffold, different substituent at C6. Relevant to obviousness.</span>
                </li>
              </ul>
            </div>

            <div className="rule-top grid gap-1 pt-4">
              <h3 className="heading-6">Section 3(d)</h3>
              <p className="body-6">Not a new form of a known drug. No salt, polymorph or ester detected.</p>
            </div>

            <div className="rule-top grid gap-1 pt-4">
              <h3 className="heading-6">Not searched</h3>
              <p className="body-6">Paid databases (CAS, Reaxys), most Indian theses, and unpublished work in other labs.</p>
            </div>
          </section>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4">
        <figcaption className="caption-2">Every report puts the decision first and the evidence one turn away.</figcaption>
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="button-sm inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-teal underline transition-colors duration-300 ease-base hover:bg-cream-raised-2"
        >
          <ArrowsClockwise size={16} aria-hidden="true" />
          {flipped ? "Show the decision" : "Show the evidence"}
        </button>
      </div>
    </figure>
  );
}
