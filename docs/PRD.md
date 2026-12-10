# Sanjeevani — Product Requirements

**Status:** Draft v0.1 · **Owner:** founding team · **Last updated:** 2026-12-10

---

## 1. Problem

Indian pharmaceutical research loses patentable work at the moment of publication.

A university chemist makes a new compound, or a cheaper route to a known one, and publishes it. In most cases that publication destroys novelty on the day it appears. Researchers widely believe India gives them 12 months after publishing. It mostly does not:

- **Section 31 of the Patents Act** gives a grace period only for a short list: display at a government-notified exhibition, a paper read before a learned society, and public working by way of trial. An ordinary journal article or preprint is not on the list.
- **Outside India there is usually no grace period at all**, so foreign rights go on publication day.
- **The reliable 12-month window** is the one a *provisional application* opens. It costs roughly ₹1,600 to e-file for an individual, startup or educational institution (verify against the current fee schedule), sets the priority date, and gives 12 months to file the complete specification.

So the cheap, correct move is almost always: **file a provisional, then publish.** Researchers don't, because they lack three things: awareness of the rule, a fast way to know whether the work is actually new, and someone to tell them the date.

Two further problems make a naive novelty check wrong:

1. **Markush claims.** Pharma patents claim whole families of structures. A compound can be absent from every example and still sit inside a generic claim. Keyword or exact-match search misses it.
2. **Section 3(d).** A new salt, polymorph or ester of a known drug is unpatentable in India without proof of enhanced *therapeutic* efficacy (Novartis v. Union of India, 2013). It can look structurally novel and still be refused.

## 2. Users

| User | What they need | What they fear |
|---|---|---|
| **Tech-transfer officer** (primary buyer) | A defensible file / don't-file decision before every faculty submission, in minutes | Missing a patentable result; wasting the filing budget on unpatentable ones |
| **Principal investigator** (primary user) | To know their deadline and whether it's worth filing, without becoming an IP expert | Delaying publication; their unpublished work leaking |
| **Registered patent agent** (reviewer) | A prior-art pack with citations, so their hours go to judgement, not search | Being handed a confident verdict with no evidence |
| **Research director / dean** | Visibility of the pipeline across departments | Reputational loss if a lab is scooped |

**Not users (yet):** generic manufacturers, investors, government. They are the Phase 4 expansion.

## 2a. What the product does

Two checks, and everything else serves them.

1. **Check the molecule.** Read the molecules out of a piece of text, then for
   each one: identity (InChIKey, formula, scaffold), drug likeness (Lipinski,
   TPSA, QED), how hard it looks to make (synthetic accessibility), novelty
   against prior art, and Section 3(d) exposure.
2. **Check the synthesis path.** Ask a retrosynthesis engine for routes back to
   purchasable starting materials, then judge each route: how many steps, can
   the materials be bought, which steps need careful handling.

The analysis is the product. It is reached directly, at `/workspace`, and does
not sit behind the marketing site.

**Everything runs on tools we control, with no per-call cost:** RDKit for
chemistry, OPSIN for names, AiZynthFinder for retrosynthesis, all open source
and local.

## 3. Goals

1. **Change behaviour:** researchers file provisionals before publishing.
2. **Be right when it matters:** never call a compound new when prior art discloses it.
3. **Be fast enough to sit in the submission workflow:** deadline answer in seconds, full report within two working days.
4. **Be trustworthy with unpublished work:** nothing a researcher uploads outlives the analysis unless they choose.

### Non-goals

- Legal opinions. Every output is a search aid for a registered patent agent.
- Filing on the user's behalf.
- Retrosynthesis or hazard prediction. Integration points exist; the logic is out of scope.
- Searching CAS or Reaxys. Licensing is a later commercial question; every report states the gap.

## 4. Success metrics

| Metric | Target | Why this one |
|---|---|---|
| **False novelty calls** on the labelled benchmark | **0** | The one failure that destroys trust |
| Prior-art recall on the benchmark | ≥ 0.90 | Missing a blocking patent costs the filing |
| Structure extraction accuracy | ≥ 0.90 | Every verdict depends on it |
| Provisionals filed *before* publication, pilot institutions | +50% vs. prior year | The behaviour change we exist for |
| Time from upload to confirmed report | ≤ 2 working days (p90) | Fits a submission cycle |
| Deadline answer latency (`/clock`) | ≤ 500 ms p95 | It has to feel instant |
| Pilot institutions active after 90 days | ≥ 3 of 5 | Real retention, not sign-ups |

## 5. Requirements

### 5.1 Disclosure clock — P0

- R1. User enters what disclosure happened or is planned, and when. System returns urgency, deadline, days remaining, whether foreign rights survive, and one recommended action.
- R2. Works without an account and without uploading anything.
- R3. Every answer carries the "not legal advice, confirm with an agent" caveat.
- R4. Encodes Section 31's actual scope. A journal article is never treated as grace-eligible.

### 5.1a Analysis workspace — P0

- R4a. Paste text at `/workspace/new`; get the molecules found, each with the
  evidence from the text.
- R4b. Names are converted to structures by OPSIN, locally. Trade names and
  structures drawn only in figures are missed, and the product says so.
- R4c. Labels with no structure (for example "7b") are listed for the
  researcher to draw.
- R4d. Each molecule has a profile: identity, properties, drug likeness,
  synthetic accessibility, and a 2D drawing.
- R4e. Route search runs on request, not automatically, because it is a tree
  search. An empty search is reported as an empty search.
- R4f. Analyses are stored in the researcher's browser, not on a server.

### 5.2 Submission and extraction — P0

- R5. Upload PDF or paste text. Max 25 MB, PDF or UTF-8 text only.
- R6. System extracts compounds, labels and reaction steps.
- R7. **Confirmation gate:** no compound verdict is produced from a structure a human has not confirmed. Researcher can accept, correct or redraw each structure.
- R8. Author-supplied SMILES / InChI arrive pre-filled but still need a click to confirm (security review L4: a document must not be able to skip the gate).

### 5.3 Prior-art search — P0

- R9. Exact-identity, scaffold and similarity search over indexed patents and papers.
- R10. Claim-coverage analysis for Markush claims, with the claim text quoted.
- R11. Only records published before the priority date count as prior art.
- R12. Every verdict lists what was *not* searched.

### 5.4 Route novelty — P1

- R13. Step-by-step precedent search for the synthetic route.
- R14. Distinguish "every step known, combination new" from "a step is new".

### 5.5 Section 3(d) screen — P0

- R15. Flag salt, polymorph, ester, stereoisomer, prodrug and particle-size forms.
- R16. Flag when the manuscript relies only on properties held insufficient (bioavailability, solubility, stability).

### 5.6 Report — P0

- R17. One page. Decision first: `file_provisional_now`, `file_process_patent_only`, `consult_agent_urgently`, or `likely_not_patentable`.
- R18. Deadline, cited prior art, open questions for the agent.
- R19. Export to PDF.

### 5.7 Institutional registry — P2

- R20. Timestamped hash commitments that prove possession without revealing structure.
- R21. Blind overlap checks between consenting institutions. A match reveals a count, never the compound, and notifies tech-transfer offices, not researchers.
- R22. Similarity matching is not offered until it can be done without leaking structure.

### 5.8 Marketing site — P0

- R23. Landing page that says plainly what the product does, with the deadline checker above the fold as the single primary action.
- R24. How it works, worked examples on public cases, FAQ (5), privacy policy, thank-you page, custom 404.
- R25. Response-time promise stated on the page and honoured operationally.
- R26. Every page: unique title and meta description, breadcrumbs (except home), social share image, structured data.
- R27. Analytics only after consent. Never on document content.

## 6. Privacy and trust requirements

- P1. Uploaded documents are deleted after the run by default (`ephemeral_documents`).
- P2. Default embeddings and LLM run on infrastructure we control. Hosted models need an explicit, documented zero-retention agreement.
- P3. Data stays in India (DPDP Act 2023).
- P4. No analytics, logging or error tracking may capture document text, structures or SMILES.
- P5. The registry never receives a structure.

## 7. Positioning

**What it is:** a pre-disclosure check that tells you whether to file and by when.

**What we say:** "Check before you publish. Know your filing deadline in seconds, and whether your compound or route is new, before a journal decides for you."

**What we don't say:** "AI-powered", "revolutionary", "guaranteed patent", "100% accurate". No invented testimonials or customer logos. Case studies use public cases and are labelled as worked examples until real pilots exist.

## 8. Open questions

1. Response-time promise (two working days): who does the human review, and how is it staffed?
2. Which patent corpus licences can we afford in Phase 2: Lens.org, SureChEMBL bulk, IPO data?
3. Do pilot institutions want on-premise from day one, or will an India-region cloud with a DPA do?
4. Do we charge institutions per seat, per submission, or a flat annual licence?
5. Who signs off the legal copy (Section 31 and 3(d) explanations) before launch?
