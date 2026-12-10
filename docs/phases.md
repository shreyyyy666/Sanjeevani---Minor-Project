# Phases

Each phase ends with something a real person uses. Exit criteria are tests that pass, not features that exist.

---

## Phase 0 — Foundations ✅ (done)

**Goal:** prove the core logic is correct in isolation.

- [x] Disclosure clock (`legal/clock.py`), 14 tests
- [x] Structure normalisation, similarity, Section 3(d), 16 tests
- [x] Chemistry-aware chunking, 19 tests
- [x] Qdrant hybrid retrieval with filters and rerank, 13 tests
- [x] Pydantic AI agents with strict schemas (not yet run against a live model)
- [x] Registry commitments and blind overlap, 12 tests
- [x] Pipeline guard rails, 10 tests
- [x] Benchmark scorer, 10 tests

**Exit:** 90 backend tests green. ✅

## Phase 0a — The analysis workspace ✅ (done 2026-12-10)

**Goal:** the two checks the product exists for, reachable directly.

- [x] Molecule detection from text: OPSIN names, explicit structures, labels (8 tests)
- [x] Molecule profile: identity, properties, drug likeness, SA score, 2D SVG (7 tests)
- [x] Route tree parsing and feasibility, with a hazard screen (21 tests)
- [x] AiZynthFinder adapter behind a backend boundary; honest when not configured
- [x] Analysis API: `/analysis/detect`, `/analysis/profile`, `/analysis/routes` (13 tests)
- [x] Workspace UI at `/workspace`, `/workspace/new`, `/workspace/[id]`
- [x] 156 backend tests, 189 frontend tests, 111 end to end

**Not done**
- Structure extraction from figures (MolScribe/DECIMER). Labels are listed for
  the researcher instead.
- Reagent abbreviations (DMF, THF, POCl3 written as a formula) are not detected.
- A structure editor for drawing the unresolved labels.

## Phase 0b — The retrosynthesis worker ✅ (code done 2026-12-10)

**Goal:** route search running as its own service, because AiZynthFinder
supports Python 3.10 to 3.12 and the API runs on 3.13.

- [x] `route-worker/`: FastAPI on 3.12 wrapping AiZynthFinder, 20 tests
- [x] One search at a time per process, since the finder holds search state
- [x] Model built at startup, so the first request does not pay for it
- [x] `HttpRouteBackend` in the API, 9 tests
- [x] Cross-service integration test over a real socket, 5 tests
- [x] Dockerfile, compose service, model volume

**Verified against the real AiZynthFinder on 2026-12-10.** The image was
built, the public data downloaded (754 MB: uspto model, ringbreaker, filter
model, templates, and the 663 MB ZINC stock), and a search run end to end.

Aspirin returned **3 routes in 5.5 s**, the first being acetic anhydride plus
salicylic acid, which is right. `parse_route_tree` read the real tree with no
change: AiZynthFinder uses `type`, `smiles`, `in_stock`, `children` and a
`metadata.classification` and `metadata.policy_probability`, exactly as
assumed. The judged result was makeable, 1 step, all materials purchasable.

Three real defects the run exposed, all fixed:

| Found | Fix |
|---|---|
| `import aizynthfinder` died: pyarrow 26 needs NumPy 2, AiZynthFinder pins 1.26 | `pyarrow<18` in the worker's requirements |
| `PolicyException: No expansion policy selected` | The config lists models but they must be selected. `_select()` now switches on one expansion policy and every filter and stock, configurable |
| Step names read `0.0 Unrecognized` | That is AiZynthFinder saying it has no name. Shown as "Unnamed step", and the class code is stripped from real names |

Then run through the product itself: pasting an aspirin methods section into
`/workspace/new` and pressing "How could this be made?" returned **12 routes**
through the full chain, browser to Next proxy to API to worker to
AiZynthFinder and back.

The hazard screen proved itself on output nobody wrote for it: one route goes
through **acetyl chloride**, and the acyl halide rule flagged it as corrosive
and moisture sensitive. That rule was written from first principles against
SMARTS, never against this route.

**Still not covered:** a target the search cannot solve, a worker that dies
mid-search, and concurrent searches under load.

## Phase 1 — Deadline checker live (weeks 1–3)

**Goal:** anyone can learn their real filing deadline in seconds, with no account and no upload. This alone changes behaviour, and it's the cheapest thing to ship.

- [ ] Marketing site: landing, how it works, worked examples, FAQ, privacy, thank-you, 404
- [ ] `/check` deadline checker against `/api/clock`
- [ ] SEO: titles, descriptions, OG image, sitemap, robots, structured data
- [ ] Consent-gated analytics
- [ ] Security headers, rate limiting on `/api/clock`
- [ ] Load test: `/api/clock` holds 1,000 concurrent users at p95 < 500 ms

**Exit criteria**
- Unit + integration + E2E green in CI
- Lighthouse ≥ 95 on performance, accessibility, best practices, SEO
- axe: zero serious or critical violations
- Security review findings fixed or logged
- Legal copy reviewed by a registered patent agent ← **blocker, needs a human**

## Phase 2 — Benchmark and corpus (weeks 3–6)

**Goal:** know whether the search works before anyone relies on it.

- [ ] Labelled benchmark: 10–20 Indian papers with known patent outcomes
- [ ] Index a first public corpus (SureChEMBL / Lens.org subset)
- [ ] Run agents against a live model; tune prompts on the benchmark
- [ ] Structure extraction from names (OPSIN), measured on the benchmark

**Exit criteria**
- Benchmark: **0 false novelty calls**, recall ≥ 0.90, structure accuracy ≥ 0.90
- Results saved per run so regressions are visible

## Phase 3 — Submission flow, pilot (weeks 6–10)

**Goal:** two or three tech-transfer offices use it on real pre-submission papers.

- [ ] `/submit`: upload → structure confirmation (Ketcher editor) → report
- [ ] Postgres job state + Temporal workers (replaces in-memory jobs)
- [ ] Accounts, institution tenancy, SSO
- [ ] PDF report export
- [ ] Patent-agent review queue
- [ ] Load test: 500 concurrent uploads without dropping jobs

**Exit criteria**
- 3 pilot institutions, ≥ 10 real submissions each
- Every report reviewed by a patent agent; disagreements logged and fed to the benchmark
- Response-time promise (2 working days) met at p90

## Phase 4 — Route novelty and registry (weeks 10–16)

- [ ] Route novelty agent on a reaction corpus (USPTO reactions, ORD)
- [ ] Institutional registry: commitments live, overlap checks between consenting partners
- [ ] Replace placeholder case studies with real pilot outcomes (with permission)

**Exit criteria**
- Route novelty benchmarked separately
- Registry pen-tested by an external party before any institution joins

## Phase 5 — Expansion (later)

- Matchmaking with manufacturers for cheaper domestic routes
- Government / research-council partnerships
- On-premise packaging for institutions that can't use cloud

---

## What's blocking on a human

| Blocker | Phase | Who |
|---|---|---|
| Legal review of Section 31 / 3(d) copy | 1 | Registered patent agent |
| GA measurement ID | 1 | Founding team |
| Production domain | 1 | Founding team |
| Benchmark papers + known outcomes | 2 | Domain expert |
| Corpus licensing decision | 2 | Founding team |
| Staffing for the 2-day report promise | 3 | Founding team |
| Pilot institution agreements | 3 | Founding team |
