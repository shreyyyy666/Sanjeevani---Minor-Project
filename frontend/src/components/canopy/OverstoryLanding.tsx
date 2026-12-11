"use client";

import * as React from "react";
import Link from "next/link";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import {
  Arrow,
  BrandMark,
  Canopy,
  CaseMock,
  GrowingTree,
  Kicker,
  Magnet,
  PhotoCanopy,
  ServiceArt,
  Split,
  ToolMark,
  type OvsCaseMockKind,
  type OvsMark,
  type OvsServiceArt,
} from "@/components/canopy/CanopyArt";
import { useTheme } from "@/components/canopy/ThemeProvider";
import { CursorReveal } from "@/components/CursorReveal";
import { DeadlineChecker } from "@/components/DeadlineChecker";
import { GraceTimeline } from "@/components/GraceTimeline";
import { JsonLd } from "@/components/JsonLd";
import { ReportCard } from "@/components/ReportCard";
import { StickyMobileCta } from "@/components/StickyMobileCta";
import { CASES } from "@/lib/cases";
import { SEASONS, formatNumber, manifestoParts, stepAt } from "@/lib/canopy-engine";
import { FAQS } from "@/lib/faq";
import { faqSchema } from "@/lib/schema";
import { SITE } from "@/lib/site";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

const useIso = typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

interface StackLogo {
  name: string;
  mark: OvsMark;
  type: "sans" | "serif" | "heavy";
}

interface CapabilityItem {
  title: string;
  art: OvsServiceArt;
  time: string;
  text: string;
  tags: string[];
  href: string;
}

interface ProcessStep {
  name: string;
  when: string;
  title: string;
  text: string;
}

interface AnchorQuote {
  quote: string;
  name: string;
  role: string;
  mark: OvsMark;
}

interface ModeCard {
  name: string;
  metricLab: number;
  metricTto: number;
  suffixLab: string;
  suffixTto: string;
  unitLab: string;
  unitTto: string;
  text: string;
  features: string[];
  cta: string;
  href: string;
  featured?: boolean;
  badge?: string;
}

const STACK_LOGOS: StackLogo[] = [
  { name: "RDKit", mark: "scribe", type: "heavy" },
  { name: "OPSIN", mark: "knot", type: "sans" },
  { name: "AiZynthFinder", mark: "slash", type: "serif" },
  { name: "Qdrant", mark: "venn", type: "sans" },
  { name: "Section 31", mark: "leaf", type: "sans" },
];

const MANIFESTO_TEXT =
  "Sanjeevani reads your draft paper before a journal does. [team] We extract every structure, verify Section 31 deadlines, [chart] and trace retrosynthesis pathways locally so unpublished work stays private [leaf] until you decide to file.";

const STATS = [
  { value: 0, suffix: " days", label: "Indian grace period for an ordinary journal article" },
  { value: 12, suffix: " mo", label: "priority window opened by a provisional application" },
  { value: 2, suffix: " days", label: "target turnaround for an agent reviewed pilot report" },
  { value: 100, suffix: "%", label: "local execution on RDKit, OPSIN, and AiZynthFinder" },
];

const CAPABILITIES: CapabilityItem[] = [
  {
    title: "Filing Deadline Clock",
    art: "clock",
    time: "Seconds",
    text: "Evaluates Section 31 of the Patents Act, 1970 against your disclosure type and date, plus whether foreign Paris or PCT rights survive.",
    tags: ["Section 31", "Provisional window", "Foreign rights", "Not legal advice"],
    href: "/check",
  },
  {
    title: "Molecular Extraction",
    art: "extract",
    time: "Local JVM",
    text: "Converts systematic chemical names with OPSIN, reads explicit SMILES and InChI strings, and lists compound labels whose structures remain only in figures.",
    tags: ["OPSIN", "SMILES & InChI", "Unresolved labels", "Browser storage"],
    href: "/workspace/new",
  },
  {
    title: "Identity & Section 3(d)",
    art: "profile",
    time: "Instant",
    text: "Strips salts, computes canonical InChIKeys, Lipinski violations, QED, SA score, 2D SVG drawings, and flags Section 3(d) therapeutic efficacy requirements.",
    tags: ["RDKit SVG", "Lipinski & QED", "SA score", "Novartis screen"],
    href: "/workspace",
  },
  {
    title: "Retrosynthesis Routes",
    art: "route",
    time: "Tree search",
    text: "Runs AiZynthFinder back to purchasable starting materials, evaluates linear step count and stock availability, and screens reactive reagent hazards via SMARTS.",
    tags: ["AiZynthFinder", "Stock check", "SMARTS hazards", "Feasibility"],
    href: "/workspace",
  },
  {
    title: "Prior Art & Pilot Review",
    art: "prior",
    time: "2 working days",
    text: "Compares confirmed structures by scaffold and patent claim scope with date-filtered local Qdrant retrieval, reviewed by a registered Indian patent agent.",
    tags: ["InChIKey match", "Date filtered", "Agent reviewed", "Zero retention"],
    href: "/pilot",
  },
];

const CASE_MOCKS: Record<string, { mock: OvsCaseMockKind; mark: OvsMark; tint: [string, string] }> = {
  "novartis-section-3d": { mock: "section3d", mark: "scribe", tint: ["#cfe3d8", "#86b49a"] },
  "published-before-filing": { mock: "clock", mark: "watch", tint: ["#e9e2cf", "#c9a865"] },
  "cheaper-route": { mock: "route", mark: "slash", tint: ["#d4e0ee", "#7d9cc4"] },
  "learned-society": { mock: "society", mark: "leaf", tint: ["#dfe8d6", "#9fbf7a"] },
};

const PROCESS_STEPS: ProcessStep[] = [
  {
    name: "Seed",
    when: "Seconds",
    title: "Check the disclosure clock",
    text: "Tell us what has been published or is scheduled, and when. We calculate your Indian filing window under Section 31 before running any chemical search.",
  },
  {
    name: "Sapling",
    when: "Local JVM",
    title: "Extract and confirm structures",
    text: "Paste a methods section or abstract in the workspace. OPSIN and RDKit read names and SMILES locally while you verify every structure and figure label.",
  },
  {
    name: "Branch",
    when: "On request",
    title: "Profile and trace synthesis",
    text: "Inspect molecular descriptors, Section 3(d) salt warnings, and on demand AiZynthFinder retrosynthesis pathways with SMARTS hazard screening.",
  },
  {
    name: "Canopy",
    when: "Within 2 days",
    title: "Agent reviewed filing decision",
    text: "University pilot submissions receive a one page decision with cited prior art, explicit search gaps, and registered patent agent sign off.",
  },
];

const ANCHORS: AnchorQuote[] = [
  {
    quote:
      "Section 3(d) requires proof of enhanced therapeutic efficacy. Better bioavailability on its own did not meet that standard.",
    name: "Supreme Court of India",
    role: "Novartis AG v. Union of India, (2013) 6 SCC 1",
    mark: "scribe",
  },
  {
    quote:
      "A journal article or preprint receives no twelve month grace period under Section 31. File a provisional application before you publish.",
    name: "Patents Act, 1970",
    role: "Section 31 disclosure exceptions",
    mark: "leaf",
  },
  {
    quote:
      "Absence of a hit is never proof of novelty. Every report lists what could not be searched and requires a registered patent agent review.",
    name: "Sanjeevani Standard",
    role: "Cite or abstain · Zero manuscript retention",
    mark: "knot",
  },
];

const MODES: ModeCard[] = [
  {
    name: "Deadline Clock",
    metricLab: 0,
    metricTto: 0,
    suffixLab: "",
    suffixTto: "",
    unitLab: "free · seconds",
    unitTto: "free · unlimited checks",
    text: "Immediate Section 31 timeline and Paris Convention foreign rights assessment with no account and no storage.",
    features: [
      "Covers journal articles, preprints, theses, and posters",
      "Identifies narrow Section 31 learned society eligibility",
      "Computes complete specification deadlines",
      "Explicit legal caveats on every output",
    ],
    cta: "Check my deadline",
    href: "/check",
  },
  {
    name: "Molecular Workspace",
    metricLab: 100,
    metricTto: 100,
    suffixLab: "%",
    suffixTto: "%",
    unitLab: "local · browser storage",
    unitTto: "local · zero retention",
    text: "Extract compounds from methods text, generate RDKit 2D structures, and run AiZynthFinder retrosynthesis routes.",
    features: [
      "OPSIN systematic name conversion + SMILES/InChI parsing",
      "Lipinski, QED, synthetic accessibility, and Section 3(d) flags",
      "On demand AiZynthFinder route trees and hazard checks",
      "Saved strictly in your browser, never on our servers",
    ],
    cta: "Open workspace",
    href: "/workspace/new",
    featured: true,
    badge: "Core tool",
  },
  {
    name: "Institutional Pilot",
    metricLab: 1,
    metricTto: 10,
    suffixLab: "",
    suffixTto: "",
    unitLab: "manuscript · trial",
    unitTto: "papers · TTO cohort",
    text: "For university technology transfer offices running full prior art and Section 3(d) screening before journal submission.",
    features: [
      "Human structure confirmation gate before search",
      "Date filtered Qdrant structure and claim comparison",
      "Reviewed by a registered Indian patent agent",
      "Manuscript text deleted immediately after completion",
    ],
    cta: "Join the pilot",
    href: "/pilot",
  },
];

function MetricRoll({ value, suffix, still }: { value: number; suffix: string; still: boolean }) {
  const ref = React.useRef<HTMLSpanElement | null>(null);
  const last = React.useRef(value);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = last.current;
    last.current = value;
    if (still || from === value) {
      el.textContent = `${formatNumber(value)}${suffix}`;
      return;
    }
    const o = { v: from };
    const t = gsap.to(o, {
      v: value,
      duration: 0.7,
      ease: "expo.out",
      onUpdate: () => {
        el.textContent = `${formatNumber(Math.round(o.v))}${suffix}`;
      },
    });
    return () => {
      t.kill();
    };
  }, [value, suffix, still]);

  return <span ref={ref}>{`${formatNumber(value)}${suffix}`}</span>;
}

export function OverstoryLanding() {
  const uid = "ovs" + React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const { scheme, season, setHasHero } = useTheme();
  const pal = SEASONS[season];

  const [still, setStill] = React.useState(false);
  const [photoFail, setPhotoFail] = React.useState(false);
  const usePhoto = !photoFail;
  const [svcOpen, setSvcOpen] = React.useState(-1);
  const [svcHover, setSvcHover] = React.useState(0);
  const [ttoMode, setTtoMode] = React.useState(false);
  const [quote, setQuote] = React.useState(0);
  const [quotePaused, setQuotePaused] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [caseIdx, setCaseIdx] = React.useState(0);

  const heroIn = React.useRef<(() => void) | null>(null);
  const heroReady = React.useRef(false);
  const gust = React.useRef<((x: number) => void) | null>(null);
  const segRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const seg = segRef.current;
    if (!seg) return;
    const updatePill = () => {
      const active = seg.querySelector('button[aria-pressed="true"]') as HTMLButtonElement | null;
      if (!active) return;
      seg.style.setProperty("--seg-x", `${active.offsetLeft}px`);
      seg.style.setProperty("--seg-w", `${active.offsetWidth}px`);
    };
    const raf = requestAnimationFrame(updatePill);
    window.addEventListener("resize", updatePill);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", updatePill);
    };
  }, [ttoMode]);

  React.useEffect(() => {
    setHasHero(true);
    return () => setHasHero(false);
  }, [setHasHero]);

  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setStill(mq.matches);
    const rafId = requestAnimationFrame(on);
    mq.addEventListener?.("change", on);
    return () => {
      cancelAnimationFrame(rafId);
      mq.removeEventListener?.("change", on);
    };
  }, []);

  const goHash = React.useCallback(
    (selector: string) => (e?: React.MouseEvent) => {
      const el = rootRef.current?.querySelector(selector);
      if (!el) return;
      e?.preventDefault();
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    },
    [],
  );

  useIso(() => {
    const r = rootRef.current;
    if (!r) return;
    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();
      mm.add(
        {
          motion: "(prefers-reduced-motion: no-preference)",
          wide: "(min-width: 820px)",
          fine: "(hover: hover) and (pointer: fine)",
        },
        (c) => {
          const { motion, wide, fine } = c.conditions as { motion: boolean; wide: boolean; fine: boolean };
          const q = gsap.utils.selector(r);
          const heroEl = q("[data-hero]")[0] as HTMLElement | undefined;
          if (!heroEl) return;
          const heroLayers = q("[data-hero] [data-layer]") as HTMLElement[];
          const heroZoom = q("[data-hero] [data-zoom]") as HTMLElement[];
          const photoMode = !!heroEl.querySelector("[data-photo]");
          const undo: (() => void)[] = [];

          if (!motion) {
            r.setAttribute("data-still", "");
            heroIn.current = null;
            return () => r.removeAttribute("data-still");
          }

          /* 1. Arrival */
          const intro = gsap.timeline({ defaults: { ease: "expo.out" } });
          intro
            .fromTo(q("[data-hero] .ovs-hero-actions"), { y: 18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1 }, 0.25)
            .fromTo(q("[data-hero] .ovs-trusted"), { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1 }, 0.8)
            .fromTo(
              q("[data-hero] .ovs-logos .ovs-logo"),
              { y: 20, autoAlpha: 0, filter: "blur(8px)" },
              { y: 0, autoAlpha: 1, filter: "blur(0px)", duration: 1, stagger: 0.07, clearProps: "filter" },
              0.9,
            )
            .fromTo(q("[data-hero] .ovs-cue"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 1 }, 1.4);

          gsap.set(heroLayers, { autoAlpha: 0 });
          if (!photoMode) gsap.set(q("[data-hero] [data-sky]"), { scale: 1.08 });
          let entered = false;
          heroIn.current = () => {
            if (entered) return;
            entered = true;
            if (photoMode && heroLayers[0]) {
              if (heroLayers[1]) gsap.set(heroLayers[1], { autoAlpha: 1 });
              gsap.fromTo(
                heroLayers[0],
                { autoAlpha: 0, scale: 1.24, rotate: -4, filter: "blur(18px) brightness(1.2)" },
                {
                  autoAlpha: 1,
                  scale: 1,
                  rotate: 0,
                  filter: "blur(0px) brightness(1)",
                  duration: 2.8,
                  ease: "expo.out",
                  clearProps: "filter",
                },
              );
              return;
            }
            gsap.to(q("[data-hero] [data-sky]"), { scale: 1, duration: 2.6, ease: "expo.out" });
            gsap.fromTo(
              heroLayers,
              { autoAlpha: 0, scale: (i: number) => 1.45 + i * 0.28, rotate: (i: number) => (i % 2 ? -6 : 6) },
              { autoAlpha: 1, scale: 1, rotate: 0, duration: 2.6, stagger: 0.14, ease: "expo.out" },
            );
          };
          if (heroReady.current) heroIn.current();

          /* 2. Rise through canopy */
          const rise = gsap.timeline({
            scrollTrigger: { trigger: heroEl, start: "top top", end: "bottom bottom", scrub: 0.9 },
          });
          const zs = [1.55, 1.95, 2.6, 3.6];
          const rs = [2, -3, 5, -9];
          if (photoMode && heroZoom[0]) {
            rise.to(heroZoom[0], { scale: 2.5, rotate: 6, ease: "power2.in", duration: 1 }, 0);
            if (heroZoom[1]) {
              rise
                .fromTo(heroZoom[1], { scale: 1.04, opacity: 0 }, { scale: 3.6, opacity: 1, ease: "power2.in", duration: 0.7 }, 0.04)
                .to(heroZoom[1], { opacity: 0, ease: "none", duration: 0.25 }, 0.74);
            }
          } else {
            heroZoom.forEach((z, i) => rise.to(z, { scale: zs[i], rotate: rs[i], ease: "power2.in", duration: 1 }, 0));
            const skyCv = q("[data-hero] [data-sky] canvas");
            if (skyCv.length) rise.to(skyCv, { scale: 1.22, ease: "none", duration: 1 }, 0);
          }
          rise
            .to(
              q("[data-hero] .ovs-copy"),
              { y: () => -window.innerHeight * 0.16, scale: 0.92, autoAlpha: 0, filter: "blur(10px)", ease: "power1.in", duration: 0.5 },
              0.05,
            )
            .to(q("[data-hero] .ovs-cue"), { autoAlpha: 0, duration: 0.1 }, 0)
            .fromTo(q("[data-hero] .ovs-veil"), { yPercent: 50 }, { yPercent: -50, ease: "power1.inOut", duration: 0.55 }, 0.45)
            .fromTo(q("[data-hero] .ovs-above"), { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.25 }, 0.62);

          /* Pointer parallax and gust on click */
          if (fine && heroLayers.length) {
            const depth = photoMode ? [16, 48] : [8, 14, 24, 40];
            const xs = heroLayers.map((l) => gsap.quickTo(l, "x", { duration: 1.4, ease: "power3.out" }));
            const ys = heroLayers.map((l) => gsap.quickTo(l, "y", { duration: 1.4, ease: "power3.out" }));
            const cx = gsap.quickTo(q("[data-hero] .ovs-copy"), "x", { duration: 1.6, ease: "power3.out" });
            const onMove = (e: PointerEvent) => {
              const b = heroEl.getBoundingClientRect();
              const nx = (e.clientX - b.left) / b.width - 0.5;
              const ny = (e.clientY - b.top) / window.innerHeight - 0.5;
              heroLayers.forEach((_, i) => {
                xs[i](-nx * (depth[i] ?? 16));
                ys[i](-ny * (depth[i] ?? 16) * 0.7);
              });
              cx(nx * 6);
            };
            heroEl.addEventListener("pointermove", onMove);
            undo.push(() => heroEl.removeEventListener("pointermove", onMove));
          }

          gust.current = (x: number) => {
            const dir = x < 0.5 ? 1 : -1;
            heroLayers.forEach((l, i) => {
              gsap
                .timeline()
                .to(l, { rotate: dir * (0.6 + i * 0.5), duration: 0.35 + i * 0.05, ease: "power2.out" })
                .to(l, { rotate: 0, duration: 1.6, ease: "elastic.out(1,0.35)" });
            });
            const burst = q("[data-hero] [data-fall='burst']") as HTMLElement[];
            burst.forEach((leaf, i) => {
              const b = heroEl.getBoundingClientRect();
              gsap.killTweensOf(leaf);
              gsap.fromTo(
                leaf,
                { x: b.width * (0.15 + Math.random() * 0.7), y: -40, rotate: Math.random() * 360, autoAlpha: 1 },
                {
                  x: `+=${dir * (80 + Math.random() * 220)}`,
                  y: window.innerHeight * (0.7 + Math.random() * 0.5),
                  rotate: `+=${220 + Math.random() * 300}`,
                  duration: 3.2 + Math.random() * 2,
                  delay: i * 0.06,
                  ease: "power1.in",
                  onComplete: () => {
                    gsap.set(leaf, { autoAlpha: 0 });
                  },
                },
              );
            });
          };
          undo.push(() => {
            gust.current = null;
          });

          const falling = q("[data-hero] [data-fall='idle']") as HTMLElement[];
          const fall = (leaf: HTMLElement, delay: number) => {
            const b = heroEl.getBoundingClientRect();
            gsap.fromTo(
              leaf,
              { x: b.width * Math.random(), y: -60, rotate: Math.random() * 360, autoAlpha: 0.9 },
              {
                y: window.innerHeight + 60,
                x: `+=${Math.random() * 240 - 120}`,
                rotate: `+=${Math.random() * 540 - 270}`,
                duration: 11 + Math.random() * 8,
                delay,
                ease: "none",
                onComplete: () => fall(leaf, Math.random() * 3),
              },
            );
          };
          falling.forEach((l, i) => fall(l, 1.6 + i * 2.4));
          q("[data-fall] > *").forEach((inner: Element, i: number) =>
            gsap.to(inner, {
              rotateX: 70,
              rotateY: 30,
              x: i % 2 ? 16 : -16,
              duration: 1.4 + (i % 3) * 0.5,
              yoyo: true,
              repeat: -1,
              ease: "sine.inOut",
            }),
          );

          /* 3. Split headings and reveal blocks */
          q("[data-split]").forEach((h: Element) => {
            gsap.fromTo(
              h.querySelectorAll("[data-w]"),
              { yPercent: 115, rotate: 3 },
              {
                yPercent: 0,
                rotate: 0,
                duration: 1.3,
                stagger: 0.045,
                ease: "expo.out",
                scrollTrigger: { trigger: h, start: "top 88%", once: true },
              },
            );
          });
          const rv = q("[data-rv]") as HTMLElement[];
          gsap.set(rv, { opacity: 0, y: 34 });
          const reveal = (b: Element[]) =>
            gsap.to(b, { opacity: 1, y: 0, duration: 1.1, stagger: 0.08, ease: "expo.out", overwrite: true });
          ScrollTrigger.batch(rv, {
            start: "top bottom",
            once: true,
            onEnter: reveal,
            onEnterBack: reveal,
          });

          /* 4. Manifesto scrub */
          const man = q("[data-manifesto]")[0];
          if (man) {
            gsap.fromTo(
              man.querySelectorAll("[data-mw]"),
              { opacity: 0.14 },
              {
                opacity: 1,
                stagger: 0.08,
                ease: "none",
                scrollTrigger: { trigger: man, start: "top 78%", end: "bottom 45%", scrub: true },
              },
            );
            gsap.fromTo(
              man.querySelectorAll(".ovs-pic"),
              { scale: 0, rotate: -12 },
              { scale: 1, rotate: 0, ease: "back.out(2)", duration: 0.9, stagger: 0.2, scrollTrigger: { trigger: man, start: "top 60%", once: true } },
            );
          }
          q("[data-count]").forEach((el: Element) => {
            const e = el as HTMLElement;
            const to = Number(e.dataset.count);
            const dec = Number(e.dataset.dec || 0);
            const o = { v: 0 };
            e.textContent = (e.dataset.pre || "") + formatNumber(0, dec) + (e.dataset.suf || "");
            gsap.to(o, {
              v: to,
              duration: 2,
              ease: "expo.out",
              scrollTrigger: { trigger: e, start: "top 88%", once: true },
              onUpdate: () => {
                e.textContent = (e.dataset.pre || "") + formatNumber(o.v, dec) + (e.dataset.suf || "");
              },
            });
          });
          q(".ovs-stat").forEach((el: Element) =>
            gsap.fromTo(el, { "--ovs-rule": 0 }, { "--ovs-rule": 1, duration: 1.4, ease: "expo.inOut", scrollTrigger: { trigger: el, start: "top 92%", once: true } }),
          );

          /* 5. Services cursor preview */
          const svcList = q(".ovs-svc-list")[0] as HTMLElement | undefined;
          const prev = q(".ovs-svc-prev")[0] as HTMLElement | undefined;
          if (svcList) {
            gsap.fromTo(
              q(".ovs-svc-row"),
              { "--ovs-rule": 0 },
              { "--ovs-rule": 1, duration: 1.4, stagger: 0.08, ease: "expo.inOut", scrollTrigger: { trigger: svcList, start: "top 85%", once: true } },
            );
          }
          if (fine && svcList && prev) {
            const px = gsap.quickTo(prev, "x", { duration: 0.6, ease: "power3.out" });
            const py = gsap.quickTo(prev, "y", { duration: 0.6, ease: "power3.out" });
            const pr = gsap.quickTo(prev, "rotate", { duration: 0.8, ease: "power3.out" });
            let lx = 0;
            const mv = (e: PointerEvent) => {
              const b = svcList.getBoundingClientRect();
              const x = e.clientX - b.left;
              px(x + 28);
              py(e.clientY - b.top - 90);
              pr(Math.max(-10, Math.min(10, (x - lx) * 0.6)));
              lx = x;
            };
            const en = () => gsap.to(prev, { autoAlpha: 1, scale: 1, duration: 0.5, ease: "expo.out" });
            const lv = () => gsap.to(prev, { autoAlpha: 0, scale: 0.6, duration: 0.4, ease: "power3.in" });
            gsap.set(prev, { autoAlpha: 0, scale: 0.6 });
            svcList.addEventListener("pointermove", mv);
            svcList.addEventListener("pointerenter", en);
            svcList.addEventListener("pointerleave", lv);
            undo.push(() => {
              svcList.removeEventListener("pointermove", mv);
              svcList.removeEventListener("pointerenter", en);
              svcList.removeEventListener("pointerleave", lv);
            });
          }

          /* 6. Work horizontal track */
          const workEl = q("[data-work]")[0] as HTMLElement | undefined;
          const track = q("[data-track]")[0] as HTMLElement | undefined;
          const stage = q("[data-workstage]")[0] as HTMLElement | undefined;
          if (wide && workEl && track && stage) {
            workEl.setAttribute("data-h", "");
            const dist = () => Math.max(0, track.scrollWidth - stage.clientWidth);
            const fit = () => {
              workEl.style.height = `${stage.offsetHeight + dist()}px`;
            };
            fit();
            ScrollTrigger.addEventListener("refreshInit", fit);
            const cards = q("[data-card]") as HTMLElement[];
            const skew = gsap.quickTo(cards, "skewX", { duration: 0.5, ease: "power3.out" });
            const slide = gsap.to(track, {
              x: () => -dist(),
              ease: "none",
              scrollTrigger: {
                trigger: workEl,
                start: "top top",
                end: "bottom bottom",
                scrub: 0.7,
                invalidateOnRefresh: true,
                onUpdate: (s) => {
                  skew(Math.max(-6, Math.min(6, s.getVelocity() / -260)));
                  setCaseIdx(stepAt(s.progress, cards.length));
                  const bar = q("[data-bar]")[0] as HTMLElement | undefined;
                  if (bar) bar.style.transform = `scaleX(${s.progress})`;
                },
                onLeave: () => skew(0),
                onLeaveBack: () => skew(0),
              },
            });
            cards.forEach((card) => {
              const m = card.querySelector("[data-mock]");
              if (m) {
                gsap.fromTo(
                  m,
                  { xPercent: 12, rotate: 2 },
                  {
                    xPercent: -12,
                    rotate: -2,
                    ease: "none",
                    scrollTrigger: { trigger: card, containerAnimation: slide, start: "left right", end: "right left", scrub: true },
                  },
                );
              }
            });
            undo.push(() => {
              ScrollTrigger.removeEventListener("refreshInit", fit);
              workEl.removeAttribute("data-h");
              workEl.style.height = "";
            });
          }

          /* 7. Growing tree process */
          const proc = q("[data-process]")[0] as HTMLElement | undefined;
          if (proc) {
            const grow = gsap.timeline({
              scrollTrigger: { trigger: proc.querySelector(".ovs-steps"), start: "top 65%", end: "bottom 70%", scrub: 0.8 },
            });
            gsap.set(proc.querySelectorAll("[data-grow]"), { strokeDasharray: 1, strokeDashoffset: 1 });
            gsap.set(proc.querySelectorAll("[data-leaves] > *"), { scale: 0, transformOrigin: "50% 50%" });
            for (let s = 0; s < 4; s++) {
              const stems = proc.querySelectorAll(`[data-grow="${s}"]`);
              if (stems.length) grow.to(stems, { strokeDashoffset: 0, duration: 1, ease: "none" }, s);
              grow.to(
                proc.querySelectorAll(`[data-leaves="${s}"] > *`),
                { scale: 1, duration: 0.7, stagger: s === 3 ? 0.01 : 0.12, ease: "back.out(2.2)" },
                s + 0.45,
              );
            }
            const sun = proc.querySelector("[data-sun]");
            if (sun) grow.fromTo(sun, { attr: { cy: 210 } }, { attr: { cy: 70 }, duration: 4, ease: "none" }, 0);
            proc.querySelectorAll(".ovs-step").forEach((st) =>
              ScrollTrigger.create({ trigger: st, start: "top 62%", end: "bottom 62%", toggleClass: { targets: st, className: "ovs-on" } }),
            );
          }

          /* 8. Finale bookend */
          const fin = q("[data-fin]")[0] as HTMLElement | undefined;
          if (fin) {
            const tl = gsap.timeline({ scrollTrigger: { trigger: fin, start: "top 75%", end: "bottom bottom", scrub: 0.9 } });
            const win = fin.querySelector(".ovs-window");
            if (win) {
              tl.fromTo(win, { "--ovs-wi": "9%", "--ovs-wr": "40px" }, { "--ovs-wi": "0%", "--ovs-wr": "0px", ease: "power2.inOut", duration: 0.6 }, 0);
            }
            const fz = fin.querySelectorAll("[data-zoom]");
            if (fin.querySelector("[data-photo]") && fz[0]) {
              tl.fromTo(fz[0], { scale: 2.4, rotate: -6 }, { scale: 1, rotate: 0, ease: "power3.out", duration: 0.9 }, 0);
              if (fz[1]) tl.fromTo(fz[1], { scale: 3.4, opacity: 1 }, { scale: 1.05, opacity: 0, ease: "power3.out", duration: 0.7 }, 0);
            } else {
              const from = [1.5, 1.9, 2.5, 3.4];
              fz.forEach((z, i) => tl.fromTo(z, { scale: from[i] ?? 1.5, rotate: i % 2 ? 6 : -6 }, { scale: 1, rotate: 0, ease: "power3.out", duration: 0.9 }, 0));
            }
            const finCopy = fin.querySelector(".ovs-fin-copy");
            if (finCopy) tl.fromTo(finCopy, { opacity: 0, y: 60, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: "power2.out" }, 0.45);
          }

          return () => {
            heroIn.current = null;
            undo.forEach((f) => f());
          };
        },
      );
    }, r);
    const raf = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => {
      cancelAnimationFrame(raf);
      ctx.revert();
    };
  }, [usePhoto]);

  useIso(() => {
    const t = window.setTimeout(() => ScrollTrigger.refresh(), 520);
    return () => window.clearTimeout(t);
  }, [svcOpen]);

  const onHeroReady = React.useCallback(() => {
    heroReady.current = true;
    heroIn.current?.();
  }, []);

  useIso(() => {
    if (still || !rootRef.current) return;
    const ws = rootRef.current.querySelectorAll("[data-quote] [data-qw]");
    if (!ws.length) return;
    const t = gsap.fromTo(ws, { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1, stagger: 0.02, ease: "expo.out" });
    return () => {
      t.kill();
    };
  }, [quote, still]);

  const copyEmail = () => {
    const done = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    };
    if (navigator.clipboard) navigator.clipboard.writeText(SITE.organisation.email).then(done, done);
    else done();
  };

  const curQuote = ANCHORS[quote % ANCHORS.length];

  return (
    <div ref={rootRef} data-still={still ? "" : undefined}>
      {/* ---------------------------------------------------------- 1. Hero */}
      <section id="hero" className="ovs-hero" data-hero data-sec="top" aria-label="Introduction">
        <div
          className="ovs-stage"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a,button")) return;
            const b = e.currentTarget.getBoundingClientRect();
            gust.current?.((e.clientX - b.left) / b.width);
          }}
        >
          {usePhoto ? (
            <PhotoCanopy src="/canopy.avif" season={season} scheme={scheme} onReady={onHeroReady} onFail={() => setPhotoFail(true)} />
          ) : (
            <Canopy seed={7} scheme={scheme} palette={pal} onReady={onHeroReady} />
          )}

          <div className="ovs-falls" aria-hidden="true">
            {Array.from({ length: 14 }, (_, i) => (
              <span key={i} className="ovs-fall" data-fall={i < 5 ? "idle" : "burst"}>
                <svg className="ovs-svg" viewBox="0 0 24 24" style={{ color: i % 3 ? "var(--ovs-accent)" : "var(--ovs-soft)" }}>
                  <path fill="currentColor" d="M2 12C6 5 14 3.5 22 12c-8 8.5-16 7-20 0z" />
                  <path d="M3 12h17" stroke="rgba(0,0,0,.25)" strokeWidth="0.8" />
                </svg>
              </span>
            ))}
          </div>

          <div className="ovs-copy">
            <h1 className="ovs-h1">
              PLANT TO PAPER
              <br />
              GENERIC TO GENOMICS
            </h1>

            <div className="ovs-hero-actions">
              <Magnet href="/workspace/new" className="ovs-btn ovs-btn-dark">
                <span>Start an analysis</span>
                <Arrow />
              </Magnet>
              <Link href="/check" className="ovs-btn ovs-btn-glass no-underline">
                Check my deadline
              </Link>
            </div>

            <p className="ovs-trusted">Built on local open source chemistry and Indian patent law</p>
            <div className="ovs-logos" role="list" aria-label="Technology and statutory stack">
              {[STACK_LOGOS.slice(0, 2), STACK_LOGOS.slice(2)].map((row, r) => (
                <div key={r} className="ovs-logo-row">
                  {row.map((l, i) => (
                    <span role="listitem" key={l.name}>
                      <span className={`ovs-logo ovs-logo-${l.type}`}>
                        <ToolMark kind={l.mark} uid={`${uid}h${r}${i}`} />
                        <span>{l.name}</span>
                      </span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <a className="ovs-cue" href="#about" onClick={goHash('[data-sec="about"]')}>
            <span className="ovs-cue-line" />
            Scroll to rise above the trees
          </a>

          <div className="ovs-veil" aria-hidden="true">
            <p className="ovs-above">File first. Publish second.</p>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------- 2. Manifesto */}
      <section className="ovs-sec ovs-manifesto" data-sec="about" id="about" aria-label="Our approach">
        <div className="ovs-wrap">
          <Kicker n="01" text="Above the canopy" />
          <p className="ovs-man" data-manifesto>
            {manifestoParts(MANIFESTO_TEXT).map((p, i) =>
              p.pic ? (
                <span key={i} className={`ovs-pic ovs-pic-${p.pic}`} aria-hidden="true">
                  {p.pic === "team" ? (
                    <>
                      <i>
                        <b>RD</b>
                      </i>
                      <i>
                        <b>OP</b>
                      </i>
                      <i>
                        <b>AZ</b>
                      </i>
                    </>
                  ) : p.pic === "chart" ? (
                    <svg className="ovs-svg" viewBox="0 0 80 40">
                      <path
                        d="M4 34 L20 26 L32 30 L48 16 L60 20 L76 6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle cx="76" cy="6" r="4" fill="currentColor" />
                    </svg>
                  ) : (
                    <BrandMark />
                  )}
                </span>
              ) : (
                <React.Fragment key={i}>
                  <span data-mw>{p.word}</span>{" "}
                </React.Fragment>
              ),
            )}
          </p>

          <dl className="ovs-stats">
            {STATS.map((s) => (
              <div key={s.label} className="ovs-stat" data-rv>
                <dd data-count={s.value} data-dec={0} data-pre="" data-suf={s.suffix}>
                  {`${formatNumber(s.value)}${s.suffix}`}
                </dd>
                <dt>{s.label}</dt>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* -------------------------------------------------- 3. Capabilities */}
      <section className="ovs-sec ovs-services" data-sec="services" aria-labelledby={`${uid}svc`}>
        <div className="ovs-wrap">
          <div className="ovs-head">
            <div>
              <Kicker n="02" text="What Sanjeevani checks" />
              <span id={`${uid}svc`}>
                <Split text="One local pipeline for the deadline, the molecule and the synthesis route." className="ovs-h2" />
              </span>
            </div>
            <p className="ovs-lede" data-rv>
              Run a filing clock check in seconds, or paste a methods section in the workspace to extract structures and routes.
            </p>
          </div>

          <div className="ovs-svc-list" onPointerLeave={() => setSvcHover(svcOpen >= 0 ? svcOpen : 0)}>
            <div className="ovs-svc-prev" aria-hidden="true">
              {CAPABILITIES.map((s, i) => (
                <div key={s.title} className="ovs-svc-art" data-on={i === svcHover ? "" : undefined}>
                  <ServiceArt art={s.art} />
                </div>
              ))}
            </div>

            {CAPABILITIES.map((s, i) => {
              const open = svcOpen === i;
              return (
                <div key={s.title} className="ovs-svc-row" data-open={open ? "" : undefined} onPointerEnter={() => setSvcHover(i)}>
                  <h3 className="ovs-svc-h">
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-controls={`${uid}svc${i}`}
                      onClick={() => setSvcOpen(open ? -1 : i)}
                      onFocus={() => setSvcHover(i)}
                    >
                      <span className="ovs-svc-n">0{i + 1}</span>
                      <span className="ovs-svc-t">{s.title}</span>
                      <span className="ovs-svc-time">{s.time}</span>
                      <span className="ovs-plus" aria-hidden="true" />
                    </button>
                  </h3>
                  <div id={`${uid}svc${i}`} className="ovs-fold" role="region" aria-label={s.title}>
                    <div>
                      <div className="ovs-svc-body">
                        <p>{s.text}</p>
                        <ul>
                          {s.tags.map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                          <li>
                            <Link href={s.href} className="font-semibold text-accent-ink">
                              Open tool →
                            </Link>
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* -------------------------------------------------- 4. Case Studies */}
      <section className="ovs-work" data-work data-sec="work" aria-labelledby={`${uid}wk`}>
        <div className="ovs-work-stage" data-workstage>
          <div className="ovs-wrap ovs-work-head">
            <div>
              <Kicker n="03" text="Case studies" />
              <span id={`${uid}wk`}>
                <Split text="What the check finds in four situations." className="ovs-h2" />
              </span>
            </div>
            <div className="ovs-work-meter" aria-hidden="true">
              <span className="ovs-work-count">
                {String(caseIdx + 1).padStart(2, "0")} / {String(CASES.length + 1).padStart(2, "0")}
              </span>
              <span className="ovs-work-track">
                <i data-bar />
              </span>
            </div>
          </div>

          <div className="ovs-track" data-track>
            {CASES.map((c, i) => {
              const cfg = CASE_MOCKS[c.slug] ?? { mock: "section3d", mark: "leaf", tint: ["#dfe8d6", "#9fbf7a"] };
              return (
                <article
                  key={c.slug}
                  className="ovs-card"
                  data-card
                  style={{ "--t1": cfg.tint[0], "--t2": cfg.tint[1] } as React.CSSProperties}
                >
                  <Link href={`/case-studies/${c.slug}`} className="ovs-card-link" aria-label={`${c.shortTitle}: ${c.title}`}>
                    <div className="ovs-card-art">
                      <span className="ovs-card-sun" />
                      <CaseMock kind={cfg.mock} label={c.label} />
                    </div>
                    <div className="ovs-card-meta">
                      <p className="ovs-card-client">
                        <ToolMark kind={cfg.mark} uid={`${uid}c${i}`} />
                        {c.shortTitle}
                        <span>{c.label}</span>
                      </p>
                      <h3 className="ovs-card-title">{c.title}</h3>
                      <p className="ovs-card-metric">
                        <b>{c.figure.value}</b>
                        <span>{c.figure.caption}</span>
                      </p>
                    </div>
                  </Link>
                </article>
              );
            })}

            <article className="ovs-card ovs-card-next" data-card>
              <Link href="/workspace/new" className="ovs-card-link">
                <BrandMark />
                <span className="ovs-card-next-t">Check your draft, next</span>
                <span className="ovs-btn ovs-btn-dark">
                  Open workspace <Arrow />
                </span>
              </Link>
            </article>
          </div>
        </div>
      </section>

      {/* ----------------------------------------- 5. Live Interactive Tools */}
      <section className="ovs-sec rule-top" data-sec="workbench" id="workbench" aria-labelledby={`${uid}wb`}>
        <div className="ovs-wrap grid gap-12">
          <div className="grid max-w-[740px] gap-4">
            <Kicker n="✦" text="Try it live" />
            <span id={`${uid}wb`}>
              <Split text="Check your filing deadline or inspect how a methods excerpt is parsed." className="ovs-h2" />
            </span>
          </div>

          <div className="grid items-start gap-8 lg:grid-cols-12">
            <div className="grid gap-8 lg:col-span-5">
              <DeadlineChecker />
              <GraceTimeline />
            </div>
            <div className="grid gap-8 lg:col-span-7">
              <ReportCard />
              <CursorReveal />
            </div>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------- 6. Process */}
      <section className="ovs-sec ovs-process" data-process data-sec="process" aria-labelledby={`${uid}pr`}>
        <div className="ovs-wrap">
          <Kicker n="04" text="How it works" />
          <span id={`${uid}pr`}>
            <Split text="From manuscript draft to filing decision in four stages." className="ovs-h2 ovs-h2-wide" />
          </span>

          <div className="ovs-proc-grid">
            <div className="ovs-tree-col">
              <div className="ovs-tree-stick">
                <GrowingTree seed={7} />
              </div>
            </div>
            <ol className="ovs-steps">
              {PROCESS_STEPS.map((s, i) => (
                <li key={s.name} className="ovs-step">
                  <p className="ovs-step-k">
                    <span>0{i + 1}</span>
                    <b>{s.name}</b>
                    <em>{s.when}</em>
                  </p>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------- 7. Legal Anchors */}
      <section
        className="ovs-shade"
        data-sec="quotes"
        aria-label="Statutory anchors and principles"
        onPointerEnter={() => setQuotePaused(true)}
        onPointerLeave={() => setQuotePaused(false)}
        onFocus={() => setQuotePaused(true)}
        onBlur={() => setQuotePaused(false)}
      >
        {usePhoto ? <div className="ovs-shade-photo" aria-hidden="true" style={{ backgroundImage: "url(/canopy.avif)" }} /> : null}
        <div className="ovs-dapple" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>

        <div className="ovs-wrap ovs-quote-wrap">
          <p className="ovs-kicker ovs-kicker-light" data-rv>
            <span className="ovs-kicker-n">( ✦ )</span>
            <span>In the shade · statutory guardrails</span>
          </p>

          <figure className="ovs-quote" data-quote aria-live="polite">
            <blockquote>
              <p>
                {curQuote.quote.split(" ").map((w, i) => (
                  <React.Fragment key={`${quote}-${i}`}>
                    <span className="ovs-w">
                      <span data-qw>{w}</span>
                    </span>{" "}
                  </React.Fragment>
                ))}
              </p>
            </blockquote>
            <figcaption>
              <span className="ovs-avatar">
                {curQuote.name
                  .split(" ")
                  .map((p) => p[0])
                  .join("")
                  .slice(0, 2)}
              </span>
              <span>
                <b>{curQuote.name}</b>
                <span>{curQuote.role}</span>
              </span>
              <span className="ovs-quote-mark">
                <ToolMark kind={curQuote.mark} uid={`${uid}q`} />
              </span>
            </figcaption>
          </figure>

          <div className="ovs-quote-nav">
            <button
              type="button"
              className="ovs-round"
              aria-label="Previous statement"
              onClick={() => setQuote((v) => (v - 1 + ANCHORS.length) % ANCHORS.length)}
            >
              <svg className="ovs-svg" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M13 8H3m4-4L3 8l4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <div className="ovs-dots">
              {ANCHORS.map((qq, i) => (
                <button
                  key={qq.name}
                  type="button"
                  aria-label={`Statement ${i + 1} of ${ANCHORS.length}`}
                  aria-current={i === quote ? "true" : undefined}
                  onClick={() => setQuote(i)}
                >
                  {i === quote ? (
                    <i key={quote} data-paused={quotePaused ? "" : undefined} onAnimationEnd={() => setQuote((v) => (v + 1) % ANCHORS.length)} />
                  ) : null}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="ovs-round"
              aria-label="Next statement"
              onClick={() => setQuote((v) => (v + 1) % ANCHORS.length)}
            >
              <Arrow />
            </button>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------- 8. Ways to Check */}
      <section className="ovs-sec ovs-pricing" data-sec="pricing" aria-labelledby={`${uid}pc`}>
        <div className="ovs-wrap">
          <div className="ovs-head">
            <div>
              <Kicker n="05" text="Ways to check" />
              <span id={`${uid}pc`}>
                <Split text="Start with the clock, open the workspace, or join the TTO pilot." className="ovs-h2" />
              </span>
            </div>
            <div className="ovs-head-side" data-rv>
              <p className="ovs-lede">Choose individual checks before submission or institutional cohort review.</p>
              <div ref={segRef} className="ovs-seg" role="group" aria-label="Mode" data-q={ttoMode ? "" : undefined}>
                <span className="ovs-seg-pill" aria-hidden="true" />
                <button type="button" aria-pressed={!ttoMode} onClick={() => setTtoMode(false)}>
                  Individual lab
                </button>
                <button type="button" aria-pressed={ttoMode} onClick={() => setTtoMode(true)}>
                  University TTO <em>Pilot</em>
                </button>
              </div>
            </div>
          </div>

          <div className="ovs-plans">
            {MODES.map((p) => {
              const val = ttoMode ? p.metricTto : p.metricLab;
              const suf = ttoMode ? p.suffixTto : p.suffixLab;
              const unit = ttoMode ? p.unitTto : p.unitLab;
              return (
                <div
                  key={p.name}
                  className="ovs-plan"
                  data-featured={p.featured ? "" : undefined}
                  data-rv
                  onPointerMove={(e) => {
                    if (still || e.pointerType !== "mouse") return;
                    const b = e.currentTarget.getBoundingClientRect();
                    gsap.to(e.currentTarget, {
                      rotateY: ((e.clientX - b.left) / b.width - 0.5) * 7,
                      rotateX: -((e.clientY - b.top) / b.height - 0.5) * 7,
                      duration: 0.5,
                      ease: "power3.out",
                      transformPerspective: 900,
                    });
                    e.currentTarget.style.setProperty("--mx", `${e.clientX - b.left}px`);
                    e.currentTarget.style.setProperty("--my", `${e.clientY - b.top}px`);
                  }}
                  onPointerLeave={(e) => gsap.to(e.currentTarget, { rotateY: 0, rotateX: 0, duration: 0.9, ease: "elastic.out(1,0.5)" })}
                >
                  {p.featured ? <span className="ovs-plan-ring" aria-hidden="true" /> : null}
                  <div className="ovs-plan-in">
                    <p className="ovs-plan-name">
                      {p.name}
                      {p.badge ? <span>{p.badge}</span> : null}
                    </p>
                    <p className="ovs-plan-price">
                      <MetricRoll value={val} suffix={suf} still={still} />
                      <small>{unit}</small>
                    </p>
                    <p className="ovs-plan-text">{p.text}</p>
                    <ul>
                      {p.features.map((f) => (
                        <li key={f}>
                          <svg className="ovs-svg" viewBox="0 0 16 16" aria-hidden="true">
                            <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                          {f}
                        </li>
                      ))}
                    </ul>
                    <Link href={p.href} className={`ovs-btn no-underline ${p.featured ? "ovs-btn-lime" : "ovs-btn-line"}`}>
                      {p.cta} <Arrow />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ 9. FAQ */}
      <section className="ovs-sec ovs-faq" data-sec="faq" aria-labelledby={`${uid}fq`}>
        <div className="ovs-wrap ovs-faq-grid">
          <div>
            <Kicker n="06" text="Questions" />
            <span id={`${uid}fq`}>
              <Split text="Questions researchers ask first." className="ovs-h2" />
            </span>
            <div className="ovs-faq-card" data-rv>
              <p>Need a patent agent to review a draft before submission, or setting up an institutional pilot?</p>
              <button type="button" className="ovs-btn ovs-btn-line" onClick={copyEmail}>
                <span aria-live="polite">{copied ? "Copied to clipboard" : SITE.organisation.email}</span>
              </button>
            </div>
          </div>

          <div className="ovs-acc">
            {FAQS.map((f, i) => (
              <FaqAccordionRow key={f.id} faq={f} defaultOpen={i === 0} uid={`${uid}fa${i}`} />
            ))}
          </div>
        </div>
        <JsonLd data={faqSchema(FAQS)} />
      </section>

      {/* --------------------------------------------------------- 10. Finale */}
      <section id="final-cta" className="ovs-fin" data-fin data-sec="contact" aria-labelledby={`${uid}cta`}>
        <div className="ovs-fin-stage">
          <div className="ovs-window">
            {usePhoto ? (
              <PhotoCanopy src="/canopy.avif" season={season} scheme={scheme} turn onFail={() => setPhotoFail(true)} />
            ) : (
              <Canopy seed={38} scheme={scheme} palette={pal} lazy />
            )}
            <div className="ovs-fin-copy">
              <h2 id={`${uid}cta`} className="ovs-fin-h">
                PLANT TO PAPER
                <br />
                GENERIC TO GENOMICS
              </h2>
              <p>
                Open the local molecular workspace, compute your Section 31 filing deadline in seconds, or request a pilot review.
              </p>
              <div className="ovs-fin-actions">
                <Magnet href="/workspace/new" className="ovs-btn ovs-btn-dark ovs-btn-xl">
                  <span>Start an analysis</span>
                  <Arrow />
                </Magnet>
                <Link href="/check" className="ovs-btn ovs-btn-glass ovs-btn-xl no-underline">
                  Check my deadline
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <StickyMobileCta />
    </div>
  );
}

function FaqAccordionRow({
  faq,
  defaultOpen,
  uid,
}: {
  faq: { id: string; question: string; answer: string };
  defaultOpen: boolean;
  uid: string;
}) {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <div id={faq.id} className="ovs-acc-item" data-open={open ? "" : undefined} data-rv>
      <h3>
        <button type="button" aria-expanded={open} aria-controls={uid} onClick={() => setOpen((o) => !o)}>
          <span>{faq.question}</span>
          <span className="ovs-plus" aria-hidden="true" />
        </button>
      </h3>
      <div id={uid} className="ovs-fold" role="region" aria-label={faq.question}>
        <div>
          <p>{faq.answer}</p>
        </div>
      </div>
    </div>
  );
}
