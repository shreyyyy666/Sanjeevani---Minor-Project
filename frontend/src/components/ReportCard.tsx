"use client";

import { ArrowsClockwise } from "@phosphor-icons/react";
import { useState } from "react";

/**
 * Sample report card that flips in 3D between the filing decision and its
 * underlying patent evidence and search-gap disclosure.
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
            <div className="flex items-center justify-between gap-3">
              <p className="caption-1 text-ink2">Sample report for an illustrative compound</p>
              <span className="caption-3 rounded-full bg-soft px-3 py-1 text-[#10150d]">Act now</span>
            </div>
            <p className="heading-4 md:heading-3">File a provisional before you submit the paper</p>

            <dl className="rule-top grid grid-cols-2 gap-x-6 gap-y-6 pt-6">
              <div className="grid gap-1">
                <dt className="caption-2">File by</dt>
                <dd className="heading-5 tabular-nums text-accent-ink md:heading-4">15 January 2027</dd>
              </div>
              <div className="grid gap-1">
                <dt className="caption-2">Days left</dt>
                <dd className="heading-5 tabular-nums text-accent-ink md:heading-4">36</dd>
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
            <p className="caption-1 text-ink2">The evidence behind it</p>

            <div className="grid gap-3">
              <h3 className="heading-6">Closest prior art</h3>
              <ul className="grid gap-3">
                <li className="grid gap-1">
                  <span className="body-1">A granted patent with a generic claim</span>
                  <span className="body-6 text-ink2">
                    The core matches. Your group at R2 is outside the claim&apos;s list.
                  </span>
                </li>
                <li className="grid gap-1">
                  <span className="body-1">A 2019 journal article</span>
                  <span className="body-6 text-ink2">
                    Same scaffold, different substituent at C6. Relevant to obviousness.
                  </span>
                </li>
              </ul>
            </div>

            <div className="rule-top grid gap-1 pt-4">
              <h3 className="heading-6">Section 3(d)</h3>
              <p className="body-6 text-ink2">
                Not a new form of a known drug. No salt, polymorph or ester detected.
              </p>
            </div>

            <div className="rule-top grid gap-1 pt-4">
              <h3 className="heading-6">Not searched</h3>
              <p className="body-6 text-ink2">
                Paid databases (CAS, Reaxys), most Indian theses, and unpublished work in other labs.
              </p>
            </div>
          </section>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4">
        <figcaption className="caption-2">Every report puts the decision first and the evidence one turn away.</figcaption>
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="ovs-btn ovs-btn-line h-10 shrink-0 px-4 text-sm"
        >
          <ArrowsClockwise size={16} aria-hidden="true" />
          {flipped ? "Show the decision" : "Show the evidence"}
        </button>
      </div>
    </figure>
  );
}
