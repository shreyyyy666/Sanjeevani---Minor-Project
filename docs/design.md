# Design

The design system and the reasoning behind it. Tokens and text styles live in `frontend/src/app/globals.css`. Rules come from the client brief and `SKILL.md` (landing-page-design). Where they disagree, the client brief wins, which the skill itself allows.

`frontend/src/test/design-lint.test.ts` enforces most of this file on every test run.

---

## 1. Direction

**Riso print on cream paper.** A credible, precise tool for chemists and tech-transfer officers. Flat colour, one typeface, generous left-aligned text, rule lines between sections instead of boxes, and one fluorescent accent used only where it earns attention.

**One thing worth looking at:** the report card in the hero. It's the real product output, shown large, and it flips in 3D to show its evidence.

**References** (tone only, nothing copied): Phage Lab's process-first story and D2C Life Science's calm regulated-science tone (Awwwards); 21st.dev's split hero, dropzone, timeline and FAQ patterns; Realtime Colors' 60/30/10 preview; Haikei's paper textures (the brief's "Hiikei"). "Scroll Goldy" couldn't be found; scroll ideas came from Awwwards' scroll collection instead.

## 2. Colour: 60 / 30 / 10, in OKLCH

| Share | Token | OKLCH | Hex | Role |
|---|---|---|---|---|
| **60** | `--cream` | `oklch(90.9% 0.047 64.1)` | `#f8dbc1` | Page background |
| | `--cream-raised` | `oklch(95.1% 0.023 65.5)` | `#faecdf` | Cards, report |
| | `--cream-raised-2` | `oklch(97.5% 0.012 65.5)` | | Inputs, hover |
| | `--rule` | `oklch(70.9% 0.043 63.4)` | `#b59c86` | Borders, dividers |
| **30** | `--teal` | `oklch(46.4% 0.069 205.9)` | `#1d646c` | Headings, footer, final band |
| | `--ink` | `oklch(34.3% 0.058 207)` | `#014148` | Body text |
| **10** | `--pink` | `oklch(65.4% 0.196 1.6)` | `#ea4f88` | Primary button, decision badge, timeline window |
| | `--pink-deep` | `oklch(50% 0.186 1.5)` | `#b01b5c` | Thin marks and error text on cream |
| | `--on-pink` | `oklch(18% 0.017 102.6)` | `#131209` | Text on pink |

### Measured contrast

| Pair | Ratio | Verdict |
|---|---|---|
| ink on cream (body) | **8.59** | ✅ |
| teal on cream (headings) | 5.14 | ✅ |
| cream on teal (footer, final band) | 5.14 | ✅ |
| near black on pink (button text) | 5.34 | ✅ |
| deep pink on cream (errors, marks) | 5.03 | ✅ |
| pink on cream | 2.66 | ❌ **Pink is never text on cream** |
| white on pink | 3.52 | ❌ Not used |

### Dark mode

Surfaces are taken only from SKILL.md B4: `#131209` base, then `#1F1F1F`, `#272727` and `#313131`. Each raised layer is lighter, which gives depth without shadows. Text is `#f8e4d2` (15.2:1), headings `#88c3cb` (9.6:1) and accent `#fa6e9d` with near-black text (6.96:1).

### Rules
- Flat colour. No gradients anywhere, including the hero gradient text SKILL.md B5 suggests; the client said no gradient text.
- No purple, no glow, no glassmorphism. The one translucency is the floating nav's background blur, which SKILL.md B7 asks for.
- **Multiply blending:** a tiling SVG paper grain is multiplied into the cream, and switches to screen blending in dark mode.

## 3. Type: one typeface

**Geist** for everything, with **Geist Mono** only for SMILES, InChIKeys and identifiers (SKILL.md B1). No italics anywhere and nothing heavier than 600.

Every text element uses a named style, defined once as a Tailwind `@utility` so responsive variants work (`heading-3 md:heading-2 lg:heading-1`):

| Style | Step | Use |
|---|---|---|
| `heading-1` | 6xl, 60/60 | Hero (lg and up) |
| `heading-2` … `heading-6` | 5xl … xl | Section, card and list headings |
| `title-1` … `title-4` | xl … sm, medium | Nav, labels, card titles |
| `body-1` … `body-6` | base / sm | Running text; 1 is strongest |
| `body-7` | lg, regular | Lead paragraphs (added per B1's naming rule) |
| `button-lg/md/sm` | lg / base / sm, semibold | Buttons only |
| `caption-1`, `caption-2` | sm | Metadata, helper text |
| `display-1` | 8xl | The 404 numeral |

Copy rules: no hyphens or dashes, sentence case, no exclamation marks, `text-wrap: balance` on headings and `pretty` on body so no word is orphaned. The hero heading and subheading are capped at 680 px, with line breaks where the thought breaks.

## 4. Space

Only the SKILL.md B2 table: 0, 2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80 and 96 px. Main buttons are 8 × 12 px. With Button-lg type that makes them 44 px tall, which meets the touch target. Group by spacing, not boxes: 8 to 16 px inside a group and 96 px between sections.

## 5. Shape

- Tailwind radii only. Cards are `rounded-2xl` (16 px) with 16 px padding, and nested elements follow **inner = outer − gap**: 8 px inside → `rounded-lg`.
- Pills are kept rare: the decision badge and the urgency label are `rounded-md`, not full pills.
- **No one-sided borders on cards.** Margin notes are plain caption text grouped by spacing. Alerts have a full border.

## 6. Motion

One curve, `cubic-bezier(0.22, 1, 0.36, 1)`. Hover and colour changes take 300 ms, layout 500 ms, reveals 700 ms, and nothing is under 200 ms. Only `transform` and `opacity` animate, plus `filter` for the icon blur and `clip-path` for the cursor reveal.

| Effect | Where | Job | Reduced motion |
|---|---|---|---|
| Scroll reveal (rise 32 px, fade) | Every home section | Paces the page, once only | Shown immediately |
| **Tagline reveal** (B11) | "File first. Publish second." | Each word goes from 30% to full ink as it crosses 60% of the viewport | Full ink |
| **3D product flip** | Hero report | Decision, then evidence | Swap, no rotation |
| **Liquid cursor reveal** | "What it reads" | Hover the manuscript to see what's extracted | Toggle button |
| **Cylinder carousel** | Case studies, ≥ 1024 px | Browse cases with buttons and arrow keys, never autoplay | Plain list |
| **Blurred icon swap** | Mobile menu toggle | List icon blurs into a cross | Instant |
| Menu stagger | Full-height mobile menu | Links rise 24 px, 60 ms apart, 400 ms cap | Instant |
| Timeline fill | Grace period diagram | The 12-month window grows as it scrolls in | Static |

No bouncing, no infinite loops, no scroll listeners: everything uses IntersectionObserver or CSS scroll timelines.

## 7. Page structure (SKILL.md A2)

Hero (outcome headline, subheadline, the checker as the single CTA, one proof line citing Section 31 and *Novartis*, and the report card) → problem and solution (the grace-period myth and the timeline) → four benefits → tagline reveal → the product in use (cursor reveal) → how it works in three steps → case studies → FAQ (5, per the client, not the skill's 6 to 12) → final CTA identical to the top, with risk reversal ("free, no account, nothing stored").

## 8. Icons

Phosphor only (SKILL.md B6): List and X for the menu, Plus for the FAQ, CaretLeft and CaretRight for the carousel and breadcrumbs, ArrowsClockwise for the flip, and Scales for the proof line. All are decorative and `aria-hidden`.
