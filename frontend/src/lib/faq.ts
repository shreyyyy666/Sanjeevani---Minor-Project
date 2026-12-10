export interface Faq {
  id: string;
  question: string;
  answer: string;
}

/**
 * The five questions. Legal statements here need sign-off from a registered
 * patent agent before launch (docs/phases.md, Phase 1 exit criteria).
 */
export const FAQS: Faq[] = [
  {
    id: "grace-period",
    question: "Doesn't India give me 12 months after I publish?",
    answer:
      "Usually not. Section 31 of the Patents Act covers a short list: display at an exhibition notified by the government, a paper read before a learned society, and public trial use. An ordinary journal article or preprint is not on it, and most other countries have no grace period at all. The window you can rely on starts when you file a provisional application: 12 months from that day. So file first, then publish.",
  },
  {
    id: "provisional",
    question: "What is a provisional application, and what does it cost?",
    answer:
      "It's a short filing that fixes your priority date. You then have 12 months to file the complete specification, and the same 12 months to file abroad. Filing online costs about ₹1,600 for individuals, startups and educational institutions. Check the Patent Office's current fee schedule before you rely on that figure.",
  },
  {
    id: "confidentiality",
    question: "Who sees my unpublished manuscript?",
    answer:
      "Our system reads it to extract compounds and routes, and a registered patent agent reviews the final report. Nobody else. By default the manuscript is deleted when the analysis finishes. The models run on infrastructure we control, inside India, so your text is not sent to an outside AI service.",
  },
  {
    id: "section-3d",
    question: "My compound is a new salt of a known drug. Can I patent it?",
    answer:
      "Possibly, but Section 3(d) sets a high bar. A new form of a known substance needs evidence of enhanced therapeutic efficacy. In Novartis v. Union of India (2013), the Supreme Court held that better bioavailability alone was not enough. The check flags this early so you can gather the right data.",
  },
  {
    id: "accuracy",
    question: "Can I rely on the result instead of a patent agent?",
    answer:
      "No. It's a search aid that does the slow part, finding and citing prior art, so the agent's time goes on judgement. Every report lists what was not searched, such as paid databases and unpublished work, and says when the evidence is too thin to call.",
  },
];
