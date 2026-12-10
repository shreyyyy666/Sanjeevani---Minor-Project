"use client";

import { useState } from "react";

import type { Faq } from "@/lib/faq";

/**
 * Overstory-styled smooth CSS grid accordion for the five core questions.
 */
export function FaqList({ faqs }: { faqs: Faq[] }) {
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <div className="ovs-acc">
      {faqs.map((faq, i) => {
        const open = openIndex === i;
        return (
          <div key={faq.id} id={faq.id} className="ovs-acc-item" data-open={open ? "" : undefined}>
            <h3>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={`faq-panel-${faq.id}`}
                onClick={() => setOpenIndex(open ? -1 : i)}
              >
                <span>{faq.question}</span>
                <span className="ovs-plus" aria-hidden="true" />
              </button>
            </h3>
            <div id={`faq-panel-${faq.id}`} className="ovs-fold" role="region" aria-label={faq.question}>
              <div>
                <p>{faq.answer}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
