# Memory

The project's long-term memory: decisions, facts that aren't in the code, findings, and things that went wrong. Newest entries at the top of each section. Anyone picking up the work reads this first.

---

## Scope

2026-12-10: Sanjeevani is a **molecular detection platform**. Two checks: the
molecule, and the synthesis path. Novelty, filing timeline, sourcing and the
institutional registry sit around those. The analysis is the product and is
reached directly at `/workspace`, not behind the marketing site. Free and
open-source tools only.

## Facts to keep straight

- **Section 31 grace period** covers: notified exhibitions, papers read before a learned society, public working by way of trial. **Not** ordinary journal articles or preprints. The product rests on this; any change needs a statute citation.
- **Provisional application** sets the priority date; the complete specification is due within 12 months. Foreign (Paris/PCT) filings run from the same date.
- **Section 3(d):** new forms of known substances need enhanced *therapeutic* efficacy. *Novartis v. Union of India* (Supreme Court, 2013): better bioavailability or stability alone was not enough.
- **Provisional e-filing fee** ≈ ₹1,600 for individuals, startups and educational institutions. **Unverified against the current schedule**; check before quoting it on the site.

## Decisions

| Date | Decision | Why | Revisit when |
|---|---|---|---|
| 2026-12-10 | **Palette B: cream / riso teal / fluorescent pink, 60/30/10** | Client chose it, replacing sand / terracotta / cobalt | — |
| 2026-12-10 | Pink is a fill only, never text on cream | Measured 2.66:1 on cream; near-black on pink is 5.34:1 | — |
| 2026-12-10 | Follow SKILL.md (landing-page-design) except where the client brief conflicts | The skill says the user wins on conflicts | — |
| 2026-12-10 | Hero has NO gradient text (skill B5 wanted it) | Client: "no gradient text" | — |
| 2026-12-10 | 5 FAQs (skill A2 wanted 6 to 12) | Client: "5 FAQs" | — |
| 2026-12-10 | Geist only, Geist Mono for data | Skill B1: one typeface; client: not Inter | — |
| 2026-12-10 | axe runs with reduced motion emulated | Measures the settled page; the tagline's 30% start (skill B11) is a transition, checked separately to end at full contrast | — |
| 2026-12-10 | Body text uses `--ink` (#014148, 8.59:1), headings `--teal` (5.14:1) | Teal alone is fine for headings but ink reads better at body size | — |
| 2026-12-10 | Worked examples, not case studies with customers | No pilots yet; inventing outcomes would be fake proof | Real pilot outcomes exist, with permission |
| 2026-12-10 | Cylinder carousel only ≥ 1024 px and with motion allowed | Research brief advised a grid for proof; the carousel stays as an enhancement, not the only path | — |
| 2026-12-10 | GA via `@next/third-parties`, rendered only after consent | DPDP Act; brief requires analytics | — |
| 2026-12-10 | Local embeddings by default | Uploading a manuscript to a hosted API is a disclosure | — |
| 2026-12-10 | Clock runs before search | Avoids burying the only useful answer | — |

## Assumptions that need a human

- [ ] **Response-time promise** ("full report within two working days") is on the site. Nobody is staffed to keep it yet.
- [ ] **Production domain.** Placeholder `https://sanjeevani.example` is used in metadata, sitemap, robots and schema. Set `NEXT_PUBLIC_SITE_URL`.
- [ ] **GA measurement ID.** Set `NEXT_PUBLIC_GA_ID`. Without it, analytics never load.
- [ ] **Organisation details for local schema** (address, phone). Placeholders are marked `TODO` in `src/lib/site.ts`.
- [ ] **Legal copy** needs review by a registered patent agent before launch.

## Research notes

- "Hiikei" in the brief → **Haikei** (haikei.app). No noise generator there; grain is a tiling SVG `feTurbulence` instead.
- "Scroll Goldy" → **not found** under any spelling. Scroll ideas came from the Awwwards scroll-animation collection instead.
- "Webwright MCP" → **not installed** in this environment. Visual checks used Playwright and the built-in browser.
- 21st.dev: many component pages need an API key; patterns were described, not copied.
- Watermelon UI pages only list block categories; no specific block was confirmed.

## Analysis stack (added 2026-12-10)

| Need | Tool | Why, and what it costs |
|---|---|---|
| Name to structure | **OPSIN** via py2opsin | Local, on the JVM. Measured: of 100 common words in scientific prose it parsed only nitrogen, argon and water, all single atoms, which are dropped. Reads systematic names, **not trade names**: "aspirin" fails, "2-acetyloxybenzoic acid" works. One JVM start costs about 2 s; names are cached after that. |
| Properties, drawing | **RDKit** | Already a dependency. The SA score comes from its contrib module. |
| Retrosynthesis | **AiZynthFinder 4.4.1** | MIT, local, **verified working 2026-12-10**: aspirin gave 3 routes in 5.5 s. Needs Python 3.10 to 3.12, so it runs as `route-worker/`, its own 3.12 service, reached over HTTP. Model files are a 754 MB download (`download_public_data /models`), not baked into the image. Pin `pyarrow<18`, or the import dies on the NumPy 2 requirement. |
| Hazards | SMARTS rules in `app/routes/hazards.py` | Nine rules for reactive groups. A screen, not a safety assessment. |

**Deliberate gaps, so nobody mistakes them for bugs**
- Reagents written as formulas or abbreviations (POCl3, DMF, i-PrOH) are not detected. OPSIN does not read them.
- Sourcing and price in India are **not checked**. `local_sourcing` stays "unknown" because we hold no supplier data, and guessing would be worse than saying nothing.
- Structures that exist only in figures are not read. Their labels are listed instead.

## Gotchas

- **AiZynthFinder does not use the models in its config until they are selected.** `AiZynthFinder(configfile=...)` reads them, then a search raises `PolicyException: No expansion policy selected`. The worker selects one expansion policy and every filter and stock when it builds the finder.
- **`classification` is often `"0.0 Unrecognized"`**, which is AiZynthFinder saying it has no name for the template, not a parse failure. Real names carry a class code prefix such as `1.7.9`.
- **Git Bash rewrites container paths.** `docker run ... download_public_data /models` became `C:/Program Files/Git/models` and failed. Prefix with `MSYS_NO_PATHCONV=1` or use PowerShell.

- **Two services both called `app`** collided on import in the cross-service test. The worker's package was renamed to `worker`; the backend keeps `app`.
- **Docker Desktop was not running** on the build machine, only the CLI, so the worker image was never built and the real AiZynthFinder has never run. See phases.md, Phase 0b.

- **Windows MAX_PATH:** the workspace path is ~180 chars and long paths are disabled. `pip install` into `backend/.venv` failed; the venv lives at a short path instead. `npm` was fine.
- **Next.js 16:** `middleware.ts` is now `proxy.ts`; route `params` are Promises; with `cacheComponents`, no `runtime` exports are allowed, and runtime data needs `<Suspense>`.
- **Next.js 16 Cache Components:** a client component reading URL data (`useParams`, `usePathname`) must sit inside `<Suspense>`, or `next build` fails to prerender the static shell. This bit the header's current-page marker on the dynamic `/workspace/[id]` route.
- **jsdom has no `<dialog>` modal methods.** `showModal`/`close` are polyfilled in `src/test/setup.ts`.
- **Regex sentinel bug:** a raw-string `\x00` in a `re.sub` replacement raised `bad escape`. Fixed with a lambda replacement.

## Security findings

Review 1, 2026-12-10: code reading plus live probing of localhost. Every fixed item has a regression test (`backend/tests/test_security.py`, `frontend/src/app/api/api.test.ts`, `frontend/src/proxy.test.ts`).

| ID | Sev | Finding | Status |
|---|---|---|---|
| H1 | High | Backend: no auth, no upload cap, PDF chosen by extension | **Fixed**: streamed 25 MB cap, `%PDF-` magic bytes, `X-Internal-Token`, compose binds 127.0.0.1 |
| H2 | High | PDF/text parsing blocked the event loop (`/health` 28.8 s during one upload) | **Fixed**: parsing in a thread with a timeout and a 200-page cap. Load test: `/health` p95 20 ms during 100 concurrent uploads |
| M1 | Med | Rate limit keyed on the client-controlled first X-Forwarded-For value | **Fixed**: rightmost hop, `TRUSTED_PROXY_HOPS` |
| M2 | Med | Route handlers buffered whole bodies before checking size | **Fixed**: streamed reader aborts past the cap |
| M3 | Med | Manuscripts never deleted; `_JOBS` unbounded | **Fixed**: `cleanup()` called, document text dropped after the report, bounded TTL job store |
| M4 | Med | Registry returned matched tokens to both parties | **Fixed**: parties get a count; `broker_matches()` only for the broker; 50k token cap per round |
| M5 | Med | Qdrant, Postgres, Ollama and the API published on 0.0.0.0 without auth | **Fixed** in compose: 127.0.0.1 binds, Qdrant API key, required secrets |
| L1 | Low | `?error=__proto__` crashed the pilot page | **Fixed**: Map lookup |
| L2 | Low | Pilot form accepted cross-site posts and any content type | **Fixed**: Origin vs Host check, form encoding required |
| L3 | Low | Year 0000 / 9999 accepted | **Fixed**: 1900 to 2100 |
| L4 | Low | `/analyse` re-runnable; author SMILES skipped the human gate | **Fixed**: 409 on re-run; SMILES pre-filled, not confirmed |
| L5 | Low | Default registry salt allowed; PBKDF2 at 200k | **Fixed**: startup guard outside dev; 600k iterations |
| L6 | Low | Hosted LLM could receive manuscripts by config alone | **Fixed**: requires `SANJEEVANI_HOSTED_PROCESSING_AGREEMENT` |
| I1 | Info | CSP needs `'unsafe-inline'` for scripts (static prerender) | **Open**: needs nonce CSP with per-request rendering |
| I2 | Info | `/docs` and `/openapi.json` public | **Fixed**: hidden outside development |
| I3 | Info | `application/json-evil` accepted | **Fixed**: exact media type |
| — | — | Pilot redirect built from Next's rewritten URL sent users to another host | **Fixed** during e2e: relative `Location` |
| — | — | Origin check compared with the server's URL, not the Host the browser used | **Fixed** during e2e |
| — | — | Model outage became a bare 500 after 8 s (found by load test) | **Fixed**: retryable 503 and no stored job. Still slow (8 s) because the agent retries; add a connect timeout |

Not yet done: `pip-audit` on the backend; an external pen test before any institution joins the registry.

## Load test results

Run 1, 2026-12-10, everything on one Windows laptop (Locust, Next.js and uvicorn competing for the same CPU). Raw CSVs are in `backend/loadtest/results/`.

| Scenario | Users | Requests | Throughput | p50 / p95 / p99 | Errors | What broke |
|---|---|---|---|---|---|---|
| Pages + `/api/clock` through Next.js | 2,000 | 32,718 | 364 req/s | clock 1.5 s / 3.8 s / 5.0 s | 8.1% | 1,885 connection resets from the single Node process; 739 rate-limited (simulated users shared 762 fake IPs); 9 × 502 |
| Backend `/clock` direct | 1,000 | 16,125 | 364 req/s | 6 ms / 79 ms / 160 ms | **0%** | Nothing |
| Uploads + `/health` probe | 120 | 3,440 | 78 req/s | health 3 ms / 20 ms / 44 ms | uploads 100% | No LLM running locally: every upload became a bare 500 after 8 s (fixed, now 503) |

**Conclusions**
1. The backend is not the bottleneck. One Next.js process serving pages and proxying the API is. Pages are prerendered, so serve them from a CDN and run several Node instances behind a load balancer for `/api/*`.
2. **Campus NAT risk:** a whole university behind one IP shares the 30-per-minute `/api/clock` budget. Raise it (for example to 300 per minute) or key on a session cookie before pilots.
3. The rate limiter is per instance. With N instances the real limit is N × 30. Move to Redis before scaling out.
4. PRD target "`/clock` p95 ≤ 500 ms" is met by the backend alone (79 ms) but **not** through the single-process frontend under 2,000 users (3.8 s). Re-run on production-shaped infrastructure before calling it met.

## UI checklist audit

(Filled in by the checklist audit.)

## UI checklist audit

Three audit subagents ran on 2026-12-10 against the production build. Full reports are in the session; open items are below.

**Fixed and re-verified on 2026-12-10** (145 frontend unit tests, 91 end-to-end tests in desktop and mobile Chrome, typecheck and lint clean). Regression tests are in `frontend/src/components/audit.test.tsx` and `e2e/site.spec.ts`.

| Finding | Fix |
|---|---|
| 60/30/10 measured 86/13/0.6 | Teal bands (benefits, how it works, final CTA, footer) and a pink tagline band. Bands alone now cover 28.5% teal and 7.1% pink at 1440 wide, before teal type and pink buttons; the e2e test holds both viewports to that |
| Pink too thin on phones (3.7%) | The tagline gets a full-screen pink moment on phones (`min-h-dvh`) |
| Dark mode used light teal full-width bands | Bands map to #272727 / #1F1F1F, with accent as text |
| Band rule turned the CTA text cream on pink (2.66:1) | Rule excludes `.btn-primary` (caught by axe) |
| Hero split "your / compound" | Three measured lines at 60px: 648, 649, 508px |
| CTA below the fold at 375x667 | Smaller mobile h1 and lead, tighter hero spacing |
| Pink "File first" chip, "Recommendation" label, card shadow | Removed |
| Mobile menu trapped in the blurred header pill | Portalled to body; full screen verified in e2e |
| Menu entrance ran about 740ms | 60ms steps, last delay capped, 200ms each: ends at 400ms |
| No current page marker on mobile; weak on desktop | `aria-current` on both; pink underline, distinct from hover |
| Tagline flipped a line at a time | Words crossing together stagger 60ms apart |
| Skeleton half the result's height | Skeleton mirrors the result's four rows |
| 502 message blamed the user's connection | Separate server error message |
| Carousel spun 270° when wrapping | Unbounded turn counter |
| "2013" decoration figure | "Refused": a new crystal form of a known drug, without efficacy data |
| Reduced motion left the lens, icon blur, button and FAQ transforms | All turned off under reduce; lens stops tracking |
| No way to withdraw analytics consent | Cookie settings control in the footer (shown when GA is configured) |
| robots blocked /thank-you; /terms missing from sitemap; case titles were just numbers; pilot copy implied partners; sample dates in the past | All fixed earlier the same day |

Kept despite the visual audit: the cylinder carousel and the paper grain, because the client asked for both by name.

**Needs the client:** `PILOT_WEBHOOK_URL` (without it, production correctly refuses sign-ups), `NEXT_PUBLIC_SITE_URL` (the placeholder domain is in every canonical, OG and schema URL), `NEXT_PUBLIC_GA_ID`, real organisation address, confirmation of the "up to ten papers", "two working days" and "servers in India" claims, and legal review of the copy.
