# Design

The Overstory Canopy design system for Sanjeevani. Tokens and styles live in `frontend/src/app/globals.css`, and source/render rules are verified by `frontend/src/test/design-lint.test.ts`, `frontend/src/components/audit.test.tsx`, and `frontend/e2e/site.spec.ts`.

---

## 1. Direction

**Looking up through the forest canopy.** Sanjeevani combines the medicinal herb heritage of its name with a calm, luminous daylight palette (`#f4f6f0` paper, `#ffffff` cards, `#3d6a12` canopy green, `#c4dc52` sunlit leaf lime, `#0e1a10` deep forest shade) and a high-contrast dusk mode (`#0b110e` night forest, `#121a16` surfaces, `#edf1e6` light ink).

Scroll choreography is powered by **GSAP + ScrollTrigger** on sticky CSS stages, paired with canvas canopy rendering (`public/canopy.avif` graded per scheme with a 4-depth-layer procedural canvas fallback).

## 2. Colour Tokens

| Token | Daylight | Dusk (`[data-scheme="dark"]`) | Role |
|---|---|---|---|
| `--ovs-paper` | `#f4f6f0` | `#0b110e` | Base reading canvas |
| `--ovs-card` | `#ffffff` | `#121a16` | Elevated interactive cards |
| `--ovs-sunk` | `#e7ece2` | `#1a241f` | Secondary inset surfaces, skeletons |
| `--ovs-mist` | `#e6eff5` | `#131d2c` | Horizon sky transition bands |
| `--ovs-ink` | `#10150d` | `#edf1e6` | Primary text |
| `--ovs-ink2` | `#4b5546` | `#a5b09d` | Secondary captions and muted text |
| `--ovs-accent` | `#3d6a12` | `#3d6a12` | Canopy green fills |
| `--ovs-accent-ink` | `#3d6a12` | `#c4dc52` | High-contrast accent text and links |
| `--ovs-soft` | `#c4dc52` | `#c4dc52` | Sunlit leaf lime primary highlights |
| `--ovs-forest` | `#0e1a10` | `#060c08` | Deep forest shade bands and footer |

## 3. Typography

- **Inter** (`--ovs-sans`): primary grotesque for headings, UI, and prose.
- **Bodoni Moda** (`--ovs-serif`): condensed Didone serif for the hero `WordMorph` word, canopy transitions, and stage labels.
- **Geist Mono** (`--ovs-mono`): exclusively for SMILES, InChIKeys, molecular formulas, and chemical excerpts.
- **No italics** anywhere in UI copy or prose; **no hyphens or dashes** in copy (chemical nomenclature and ISO dates keep theirs).

## 4. Motion & Storyboard

1. **Arrival & Alive**: Floating pill navbar drops in, headline rises line-by-line, `WordMorph` flips condensed serif terms, falling leaves flutter with pointer depth parallax, and clicking the canopy triggers an elastic wind gust.
2. **Rise**: Sticky scroll stage zooms through the rim of the trees as mist sweeps up into the Manifesto.
3. **Manifesto & Counters**: Word-by-word scroll scrub opacity reveal with inline SVG/badge pills and animated rule counters.
4. **Capabilities**: Expandable accordion rows with bottom-up lime hover fill and a cursor-following SVG illustration preview.
5. **Case Studies Track**: Sticky horizontal scroll track on desktop (`>= 820px`) with scroll-velocity skew, inner UI mock parallax, and vertical stacking on mobile.
6. **Live Workbench**: Real backend-connected `DeadlineChecker` (`/api/clock`), 12-month `GraceTimeline`, 3D flippable `ReportCard`, and clip-path `CursorReveal`.
7. **Process Tree**: Sticky 4-stage `GrowingTree` SVG drawing stems, branches, leaves, and rising sun alongside the 4 workflow steps.
8. **Shade Quotes**: Deep forest canopy band with drifting dappled light, word-rise transitions, and pause-on-hover timer dots.
9. **Ways to Check**: Segmented pill switch (`Individual lab` / `University TTO`) with rolling counters, 3D pointer tilt, spotlight hover, and spinning conic light border on the featured Workspace card.
10. **FAQ & Finale**: Smooth CSS-grid accordion with copy-email card, followed by a sticky clip-path canopy window bookend and the dark forest footer with live Bengaluru clock and rising full-width `Sanjeevani` wordmark.

Every animated effect honours `prefers-reduced-motion: reduce`.
