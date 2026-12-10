# Architecture

How Sanjeevani is put together, and why each piece is the shape it is.

---

## 1. System overview

```
                         ┌──────────────────────────────┐
  Browser ──HTTPS──────▶ │  Next.js frontend (Vercel /  │
                         │  India-region container)     │
                         │  - marketing site (static)   │
                         │  - deadline checker          │
                         │  - upload + confirm flow     │
                         └──────────────┬───────────────┘
                                        │ /api/* proxy (same-origin, no CORS)
                                        ▼
                         ┌──────────────────────────────┐
                         │  FastAPI  (backend/app/api)  │
                         │  - /clock          sync      │
                         │  - /submissions    job       │
                         └──┬─────────┬─────────┬───────┘
                            │         │         │
              ┌─────────────┘         │         └──────────────┐
              ▼                       ▼                        ▼
     ┌─────────────────┐   ┌───────────────────┐   ┌──────────────────────┐
     │ Qdrant          │   │ LLM serving       │   │ Postgres (planned)   │
     │ dense + sparse  │   │ vLLM / Ollama /   │   │ job state, audit log │
     │ + structure vec │   │ NVIDIA endpoint   │   │ registry commitments │
     └─────────────────┘   └───────────────────┘   └──────────────────────┘
```

Everything runs in an Indian region. Nothing in this diagram calls a third party with document content unless a deployment explicitly configures it.

## 2. Backend modules

| Module | Responsibility | Depends on |
|---|---|---|
| `legal/clock.py` | Filing window from disclosure history. Pure function, no I/O. | nothing |
| `chem/structures.py` | Parse + normalise structures → InChIKey, skeleton, scaffold | RDKit |
| `chem/similarity.py` | Fingerprints, Tanimoto, match classification, substructure | RDKit |
| `chem/section3d.py` | Section 3(d) screen | structures, similarity |
| `ingest/documents.py` | PDF/text → classified sections, labels, yields | pymupdf4llm |
| `ingest/chunking.py` | Chemistry-aware semantic chunking | embeddings (optional) |
| `rag/embeddings.py` | Local BGE-M3 / OpenAI / hashing fallback | sentence-transformers, openai |
| `rag/store.py` | Qdrant collection, indexing, hybrid search, filters | qdrant-client |
| `rag/rerank.py` | Cross-encoder rerank + domain boosts | sentence-transformers |
| `rag/retrieval.py` | Query expansion, date filter, fusion orchestration | store, rerank |
| `chem/detect.py` | Molecules in text: OPSIN names, explicit structures, labels | structures, py2opsin |
| `chem/profile.py` | Identity, properties, drug likeness, SA score, 2D SVG | RDKit |
| `routes/tree.py` | AiZynthFinder route trees to steps and materials | nothing |
| `routes/hazards.py` | SMARTS screen for reagents that need care | RDKit |
| `routes/feasibility.py` | Judging a route: length, stock, hazards | routes/* |
| `routes/backends.py` | The retrosynthesis boundary: null, HTTP worker, in process | config, routes/tree, httpx |
| `agents/*` | Pydantic AI agents with strict output schemas | pydantic-ai, rag, chem |
| `registry/commitments.py` | Hash commitments, blind overlap | stdlib crypto |
| `pipeline.py` | Stage orchestration + confirmation gate | everything |
| `benchmark.py` | Accuracy scoring against labelled cases | nothing |
| `api.py` | HTTP surface | pipeline |

**Dependency rule:** arrows point down the table only. `clock`, `structures` and `benchmark` import nothing from the app. That keeps the parts that must be correct easy to test in isolation.

## 3. The pipeline

```
CLOCK ──▶ PARSE ──▶ CHUNK ──▶ EXTRACT ──▶ AWAIT_CONFIRMATION ──▶ SEARCH ──▶ ASSESS ──▶ REPORT ──▶ DONE
  │                                            ▲      │
  │                                            │      └─ refuses if no human-confirmed structure
  └─ runs first: if novelty is already lost,   │
     the report pivots to process patents      └─ researcher confirms / redraws structures
```

**Why the clock runs first.** If the work was published in a journal eight months ago with nothing filed, compound novelty is settled before any search. Running the search anyway produces a report that buries the only useful answer: whether a process patent is still open.

**Why there is a gate.** Structures read by a model from a PDF are wrong often enough that a verdict built on one would be confidently wrong. The gate is enforced in `run_search`, not in the UI, so no client can skip it.

## 4. Retrieval

Three channels on every Qdrant point, fused server-side with reciprocal rank fusion:

| Vector | Content | Catches |
|---|---|---|
| `text` (dense) | BGE-M3 embedding | Paraphrase, same idea in different words |
| `sparse` | Hashed lexical weights | Exact chemical names, reagents, patent numbers |
| `structure` | 2048-bit Morgan fingerprint | Structurally similar compounds, whatever they're called |

Then:

1. **Exact-identity lookup** by InChIKey, kept separate from ranked results because one hit is decisive.
2. **Cross-encoder rerank** of ~60 candidates down to 12.
3. **Domain boosts:** claim text × 1.35, same skeleton × 1.5, same scaffold × 1.2. Hand-set until the benchmark exists to tune them.
4. **Hard date filter** on `published_ts`. A record published after the priority date is not prior art.

## 5. Models

| Role | Default | Production on-premise | Why |
|---|---|---|---|
| Claim reading, novelty, report | Nemotron Ultra via NVIDIA endpoint | Same weights on vLLM | Long-context reasoning; follows cite-or-abstain |
| Extraction, tagging | Qwen2.5 14B via Ollama | vLLM | Runs many times per doc; big model is wasted here |
| Embeddings | BGE-M3, local | same | 8k context, multilingual, text never leaves the network |
| Rerank | bge-reranker-v2-m3, local | same | Claim language defeats embedding similarity |

All LLM providers speak the OpenAI wire format; switching is config (`SANJEEVANI_LLM_PROVIDER`).

## 5a. Analysis: how a molecule gets checked

```
text ──▶ detect_molecules()                     app/chem/detect.py
          ├─ explicit SMILES / InChI            unambiguous
          ├─ chemical names ──▶ OPSIN (JVM)     local, no network
          └─ labels (3a, 7b) ──▶ unresolved     the researcher draws these
                    │
                    ▼  merged by InChIKey, single atoms dropped
          profile_molecule()                    app/chem/profile.py
          └─ RDKit: identity, Lipinski, TPSA, QED, SA score, 2D SVG
                    │
                    ▼  on request only
          RouteSearchBackend.find_routes()      app/routes/backends.py
          └─ AiZynthFinder ──▶ route trees ──▶ parse_route_tree()
                                                   │
                                                   ▼
                              assess_route()    app/routes/feasibility.py
                              steps · stock · hazards · confidence
```

**Why the retrosynthesis sits behind an adapter.** AiZynthFinder supports
Python 3.10 to 3.12; the API runs on 3.13. It therefore runs as its own
service, `route-worker/`, on Python 3.12, and the API reaches it over HTTP:

| Backend | When | Behaviour |
|---|---|---|
| `NullBackend` | nothing configured (default) | Says what to install and set. Never invents a route. |
| `HttpRouteBackend` | `ROUTE_BACKEND=worker` + a URL | Posts the target to the worker, parses the trees it returns |
| `AiZynthFinderBackend` | `ROUTE_BACKEND=aizynthfinder` | In process, for a deployment that already runs 3.12 |

The worker returns route trees and nothing else. Parsing and the feasibility
judgement stay in the API, so there is one place where that logic lives and
one place to test it. An empty search result is never reported as "this
cannot be made".

**Why analyses live in the browser.** An unpublished manuscript is the most
sensitive thing a researcher owns. The text is sent once for one analysis and
deleted when it finishes; the result is kept in `localStorage`, so there is no
server-side copy to leak, subpoena or forget to delete. The cost is that an
analysis does not follow the researcher to another device, which the UI says.

## 6. Frontend

**Stack:** Next.js (App Router), TypeScript strict, Tailwind v4 with OKLCH tokens, Vitest + Testing Library, Playwright.

| Route | Rendering | Purpose |
|---|---|---|
| `/` | Static | Landing; deadline checker above the fold |
| `/how-it-works` | Static | The pipeline in plain language |
| `/case-studies` | Static | Worked examples on public cases |
| `/case-studies/[slug]` | Static (SSG) | One case each |
| `/faq` | Static | 5 questions, FAQPage schema |
| `/check` | Client | Full deadline checker |
| `/submit` | Client | Upload → confirm → result |
| `/workspace` | Static shell | Analyses saved in this browser |
| `/workspace/new` | Static | Paste text, find molecules |
| `/workspace/[id]` | Client | The analysis: molecules, profile, routes |
| `/thank-you` | Static | After submission / contact |
| `/privacy` | Static | Privacy policy |
| `not-found` | Static | Custom 404 |
| `robots.txt`, `sitemap.xml` | Route handlers | SEO |
| `opengraph-image` | Edge, generated | Social share image |

**API access.** The browser never talks to FastAPI directly. Next.js route handlers under `/api/*` proxy to the backend, so:

- no CORS surface,
- the backend URL and any keys stay server-side,
- request size and rate limits are enforced at the edge before Python sees the request.

**Analytics.** Google Analytics loads only after the user consents. Upload and confirm pages send page views only, never form contents.

## 7. Data and privacy

| Data | Where | Lifetime |
|---|---|---|
| Uploaded manuscript text | Memory, then Qdrant under `submission:<id>` | Deleted at end of run (`ephemeral_documents=true`) |
| Normalised structures | Job state | Until report is downloaded + 7 days (planned) |
| Prior-art corpus | Qdrant | Permanent; public data |
| Registry commitments | Postgres (planned) | Permanent; digest only, nonce never stored |
| Analytics | Google Analytics | Consent-gated; page views only |

## 8. Security boundaries

- **Upload:** size cap, MIME + magic-byte check, PDF parsed in a worker with a timeout. A malicious PDF must not be able to hang the API.
- **Prompt injection:** manuscript text reaches LLMs. Agents have read-only tools and strict output schemas; nothing a document says can trigger a write, a network call, or a change of instructions.
- **Rate limiting:** per IP on `/api/clock`, per account on `/api/submissions`.
- **Headers:** CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, frame-ancestors none.
- **Secrets:** never in the client bundle. Only `NEXT_PUBLIC_GA_ID` is public.

Findings from each security review are logged in `memory.md`.

## 9. Scaling

| Component | Bottleneck | Plan |
|---|---|---|
| `/clock` | None meaningful; pure CPU | Horizontal; cache at edge |
| Upload + parse | PDF parsing CPU, memory | Worker pool with queue (Temporal), not the API process |
| Extraction / LLM | GPU throughput | vLLM continuous batching; queue with backpressure |
| Qdrant | Memory for HNSW | Fingerprints `on_disk`; shard by corpus |
| Job state | In-process dict today | **Must move to Postgres before multi-instance** |

The load test in `backend/loadtest/` measures where this breaks today.

## 10. Decisions log

| # | Decision | Alternatives | Why |
|---|---|---|---|
| D1 | Clock before search | Search first | Avoids burying the only useful answer when novelty is already lost |
| D2 | Confirmation gate in backend | UI-only gate | No client can skip it |
| D3 | Local embeddings default | OpenAI | Uploading a manuscript to a hosted API is a disclosure |
| D4 | Three vectors in one Qdrant collection | Separate structure DB | One query fuses all channels |
| D5 | No similarity matching in registry | Fingerprint matching | Fingerprints leak structure |
| D6 | Overlap → notify offices, not researchers | Notify both labs | Notifying labs starts a publication race |
| D7 | Next.js proxy for API | Direct browser → FastAPI | No CORS, secrets stay server-side, edge rate limits |
| D11 | OPSIN for names, locally on the JVM | A hosted name resolver | Sending a name from an unpublished paper is a disclosure |
| D12 | Molecules with one heavy atom are dropped | Report everything OPSIN parses | Otherwise "under nitrogen" and "stored in water" become findings |
| D13 | Route search only on request | Search with the profile | It is a tree search on a worker, not a lookup |
| D14 | Analyses stored in the browser | A server-side workspace | No server-side copy of unpublished work |
| D8 | Cream / teal / fluorescent pink palette (60/30/10) | Sand / terracotta / cobalt | Chosen by the client on 2026-12-10. Pink is a fill only: it fails as text on cream (2.66:1) |
| D9 | Rate-limit key from the right of X-Forwarded-For | First entry | The first entry is client-controlled (security review M1) |
| D10 | Parties learn an overlap count, never tokens | Return matched tokens | Returned tokens let a party map matches back to its own compounds (M4) |
