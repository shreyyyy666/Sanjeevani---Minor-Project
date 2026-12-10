# Sanjeevani

A molecular detection platform for Indian pharmaceutical research. It does two
things, and everything else serves them:

1. **Checks the molecule** — reads the molecules out of a draft paper, then for
   each one: identity, properties, drug likeness, how hard it looks to make,
   novelty against prior art, and Section 3(d) exposure.
2. **Checks the synthesis path** — asks a retrosynthesis engine for routes back
   to purchasable starting materials, then judges each route on length,
   availability and handling.

Around those sit the filing timeline, the prior-art search and the institutional
registry.

Every tool is free and open source, and runs locally: **RDKit** for chemistry,
**OPSIN** for names, **AiZynthFinder** for retrosynthesis, **Qdrant** for
retrieval. An unpublished manuscript never reaches a third party.

---

## The three services

```
┌───────────────────────────────────────────────────────────────────────┐
│  frontend/           Next.js 16 · TypeScript · Tailwind v4            │
│                                                                        │
│  Marketing site          Analysis workspace (the product)             │
│  /  /how-it-works        /workspace          list, in this browser    │
│  /faq  /case-studies     /workspace/new      paste text               │
│  /check  /pilot          /workspace/[id]     molecules, profile,      │
│  /privacy  /terms                            routes                   │
│                                                                        │
│  Browser never calls Python directly. Every call goes through a        │
│  same-origin route handler under src/app/api/, which caps the body,    │
│  rate limits, and keeps the backend address server side.               │
└────────────────────────────────┬──────────────────────────────────────┘
                                 │  /api/* → BACKEND_URL
                                 ▼
┌───────────────────────────────────────────────────────────────────────┐
│  backend/            FastAPI · Python 3.13 · RDKit · Qdrant           │
│                                                                        │
│  /analysis/detect    text      → molecules (OPSIN + RDKit)            │
│  /analysis/profile   structure → identity, properties, 2D drawing     │
│  /analysis/routes    structure → routes + feasibility                 │
│  /clock              dates     → filing deadline (Patents Act s.31)   │
│  /submissions/*      a full prior-art run, with a human gate          │
└────────────────────────────────┬──────────────────────────────────────┘
                                 │  only for /analysis/routes
                                 ▼
┌───────────────────────────────────────────────────────────────────────┐
│  route-worker/       FastAPI · Python 3.12 · AiZynthFinder            │
│                                                                        │
│  POST /routes        structure → raw route trees                      │
│                                                                        │
│  Its own image because AiZynthFinder supports Python 3.10 to 3.12      │
│  and the API runs on 3.13. It returns trees and nothing else: the      │
│  parsing and the judgement stay in the backend, in one place.          │
└───────────────────────────────────────────────────────────────────────┘
```

## One request, end to end

Pasting a methods section and asking how a molecule could be made:

| # | Where | What happens |
|---|---|---|
| 1 | `frontend/src/components/workspace/NewAnalysisForm.tsx` | The text is posted to `/api/analysis/detect` |
| 2 | `frontend/src/app/api/analysis/detect/route.ts` | Body capped at 400 KB, rate limited, forwarded to the backend with the internal token |
| 3 | `backend/app/api.py` → `chem/detect.py` | Names go to OPSIN on the JVM; SMILES and InChI are read directly; labels with no structure are listed |
| 4 | `frontend/src/lib/analysis.ts` | The reply is validated and renamed to camelCase, then saved **in the browser** |
| 5 | `AnalysisView` → `/api/analysis/profile` → `chem/profile.py` | RDKit computes identity, Lipinski, TPSA, QED, synthetic accessibility and a 2D SVG |
| 6 | `RoutePanel` → `/api/analysis/routes` → `routes/backends.py` | Only when the researcher asks: a tree search is expensive |
| 7 | `route-worker/app/finder.py` | AiZynthFinder searches, one search at a time per process |
| 8 | `backend/app/routes/tree.py` → `feasibility.py` | Trees become steps and materials; the route is judged on length, stock and hazards |

## Repository layout

```
sanjeevani/
├── frontend/                 Next.js app
│   ├── src/app/              routes: pages and /api/* proxies
│   ├── src/components/       UI, with workspace/ for the product
│   ├── src/lib/              types, parsing, storage, design tokens
│   ├── src/test/             design lint: enforces docs/design.md
│   └── e2e/                  Playwright, desktop and mobile
├── backend/                  FastAPI app
│   ├── app/chem/             structures, detection, profile, Section 3(d)
│   ├── app/routes/           route trees, hazards, feasibility, backends
│   ├── app/rag/              embeddings, Qdrant, reranking, retrieval
│   ├── app/agents/           Pydantic AI agents with strict schemas
│   ├── app/legal/clock.py    the filing deadline
│   ├── app/ingest/           PDF parsing, chemistry-aware chunking
│   ├── app/registry/         blind overlap between institutions
│   └── loadtest/             Locust
├── route-worker/             AiZynthFinder service, Python 3.12
└── docs/                     PRD, architecture, rules, phases, design, memory
```

## Running it

```bash
# 1. Infrastructure
cd sanjeevani
export QDRANT_API_KEY=... INTERNAL_TOKEN=... REGISTRY_SALT=...
docker compose up -d qdrant postgres ollama

# 2. Retrosynthesis model, about 1 GB, once
docker compose run --rm route-worker download_public_data /models
docker compose up -d route-worker

# 3. Backend
cd backend
python -m venv .venv && .venv/bin/pip install -r requirements.txt
uvicorn app.api:app --port 8080

# 4. Frontend
cd ../frontend
npm install
npm run dev
```

OPSIN needs a Java runtime on `PATH`. Without one, name lookup is skipped and
only structures written out in the text are found; the UI says so.

## Tests

```bash
cd backend      && pytest                 # 170 tests
cd route-worker && pytest                 # 20 tests
cd frontend     && npm test               # 189 tests
cd frontend     && npx playwright test    # 111 tests, desktop and mobile
```

The frontend suite includes a design lint that fails the build on a spacing
value, font, gradient or motion curve that `docs/design.md` forbids.

## The rules this codebase keeps

- **Never call something novel because a search found nothing.** Absence of a
  hit is a search gap, and every report lists what was not searched.
- **No verdict on a structure a human has not confirmed.** Enforced in
  `run_search`, not in the UI, so no client can skip it.
- **The deadline is computed before the search**, because if novelty is already
  lost the useful answer is about process patents instead.
- **Sourcing in India is "unknown"**, not estimated. We hold no supplier data.
- **Analyses live in the browser.** The text is sent once and deleted; there is
  no server-side copy of unpublished work.
- **Nothing is a legal opinion.** Every report goes to a registered patent agent.

See `docs/rules.md` for the full set, and `docs/memory.md` for the decisions
and the measured security and load-test results.
