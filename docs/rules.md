# Rules

Non-negotiable rules for anyone (human or agent) working in this repo. If a rule blocks you, change the rule in a reviewed commit. Don't route around it.

---

## 1. Development process

### 1.1 Test-driven, every time

1. **Red:** write the test first. Run it. Watch it fail for the right reason.
2. **Green:** write the least code that passes.
3. **Refactor:** clean up with the test still green.

A PR whose tests were written after the code is sent back. The commit history should show the test arriving first or alongside, never after.

### 1.2 Test layers

| Layer | Tool | Scope | Must run in |
|---|---|---|---|
| Unit | pytest / Vitest | One module, no network, no disk beyond `tmp_path` | < 10 s total per side |
| Integration | pytest (in-memory Qdrant), Vitest + MSW | Module boundaries, API contracts | < 60 s |
| End-to-end | Playwright | Real browser, real routes, mocked backend | CI on every PR |
| Load | Locust | Throughput and failure points | Before each release |
| Security | Manual + agent review | Per completed feature | Before merge of the feature |

### 1.3 Definition of done for a feature

- [ ] Unit tests written first and passing
- [ ] Integration test covers its boundary
- [ ] E2E test if it has UI
- [ ] Security review done; findings fixed or logged in `memory.md` with a reason
- [ ] Accessibility: keyboard path works, axe clean
- [ ] Docs touched if behaviour changed

## 2. Correctness rules (the product depends on these)

1. **Never call something novel because a search found nothing.** Absence of a hit is a search gap; report it as one.
2. **No compound verdict from an unconfirmed structure.** Enforced in `run_search`. Do not move it to the UI.
3. **Prior art is date-filtered.** Anything published after the priority date is excluded at the query, not after.
4. **A journal article is never grace-eligible.** If you change `GRACE_ELIGIBLE_DISCLOSURES`, cite the statute in the commit.
5. **Every report carries the not-legal-advice caveat.** Tests assert it.
6. **Abstaining is allowed.** `cannot_tell` is a correct answer under weak evidence.

## 3. Privacy rules

1. No document text, SMILES, InChIKey or structure in logs, analytics, error trackers or URLs.
2. Uploaded documents are deleted after the run unless the user opts in to keeping them.
3. No hosted model receives document content without a written zero-retention agreement recorded in `memory.md`.
4. Analytics load only after consent.
5. The registry never receives a structure. If a feature needs one, the feature is wrong.

## 4. Security rules

1. Validate at the edge: size, type (by magic bytes, not extension), and rate.
2. Treat every manuscript as hostile: it reaches an LLM. Agents get read-only tools only.
3. Secrets live in env, never in client bundles. Only `NEXT_PUBLIC_*` values are public, and the only one allowed is the GA measurement ID.
4. Security headers on every response (see `next.config.ts`).
5. Dependencies pinned; `npm audit` and `pip-audit` clean of high/critical before release.

## 5. Code rules

### Python
- Type hints on everything; `from __future__ import annotations`.
- Pydantic models for anything crossing a boundary.
- Google-style docstrings on public functions.
- No bare `except:`. Catch what you mean.

### TypeScript
- `strict: true`. No `any` without a comment saying why.
- Server components by default; `"use client"` only where interaction needs it.
- No data fetching in client components except through `/api/*`.

### Both
- Small modules, one job each. If a file passes ~400 lines, split it.
- Names say what the thing does. No `utils.ts`, no `helpers.py`.

## 6. Design rules (frontend)

Full spec in `design.md`. The short version, which a PR reviewer checks:

**Never**
- Purple anything. Gradients of any kind, including gradient text.
- Glow, neon, or glassmorphism.
- Emoji in navigation.
- A pill badge above the headline.
- Hype words: *revolutionary, seamless, cutting-edge, unlock, supercharge, AI-powered, game-changing, effortless, next-gen, empower*.
- Centred-everything layouts. Left-align body content.
- More than one primary button per view.
- Fake reviews, testimonials, logos or user counts.
- Tiny all-caps labels.
- An icon in a box in every card corner.
- Bouncing, wobbling, or infinite decorative animation.
- Filler badges ("New!", "Beta", "Trusted").
- Italics for random emphasis.
- Monospace except for SMILES, InChIKeys, patent numbers and code.
- Inter, Roboto, Arial, Open Sans, Helvetica. The site uses Geist only (Geist Mono for data).
- Hyphens or dashes in copy. Rewrite the phrase. Chemical names and identifiers are data and keep theirs.
- One-sided borders on cards. Gradients of any kind, including the hero gradient text SKILL.md suggests (the client overrides it).

**Always**
- Spacing from the SKILL.md B2 table only: 0, 2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96 px.
- Text through named styles only (heading-1 … caption-2). No raw `text-lg`, no `text-[19px]`.
- Motion on `cubic-bezier(0.22,1,0.36,1)`, never under 200 ms.
- `src/test/design-lint.test.ts` enforces all of the above on every test run.
- Colours from tokens, defined in OKLCH.
- Inner radius = outer radius − padding for nested surfaces.
- `tabular-nums` on any number that changes or aligns.
- `dvh`, not `vh`, for full-height mobile sections.
- `prefers-reduced-motion` honoured by every animation.
- Text contrast ≥ 4.5:1 body, ≥ 3:1 large text.
- Alt text on every meaningful image; `alt=""` on decorative ones.
- A loading state for anything over 100 ms; skeletons for over 1 s.
- Visible focus rings.

## 7. Copy rules

- Say what it does: "Check whether your compound is already patented before you publish."
- Specific beats impressive: "Deadline in seconds; full report in two working days" beats "Lightning-fast insights".
- Verb-first buttons: "Check my deadline", never "Submit" or "Get started".
- Errors never blame the user and always offer a next step.
- Case studies are public cases or clearly-labelled worked examples until real pilots exist.

## 8. Git rules

- Branch per feature. Conventional commit prefixes (`feat:`, `fix:`, `test:`, `docs:`, `sec:`).
- Never commit `.env`, keys, or real manuscripts.
- Squash-merge after review.
