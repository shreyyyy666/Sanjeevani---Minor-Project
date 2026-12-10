"use client";

import * as React from "react";
import Link from "next/link";
import { gsap } from "gsap";

import {
  LAYERS,
  drawLayer,
  drawSky,
  gradePixel,
  mulberry32,
  type OvsPalette,
  type OvsScheme,
  type OvsSeason,
} from "@/lib/canopy-engine";

const useIso = typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

export type OvsMark = "watch" | "slash" | "scribe" | "knot" | "venn" | "leaf";
export type OvsServiceArt = "clock" | "extract" | "profile" | "route" | "prior";
export type OvsCaseMockKind = "section3d" | "clock" | "route" | "society";

/* ------------------------------------------------------------------- marks */

export function ToolMark({ kind, uid }: { kind?: OvsMark; uid: string }) {
  const common = { className: "ovs-svg", viewBox: "0 0 24 24", "aria-hidden": true as const };
  switch (kind) {
    case "watch":
      return (
        <svg {...common} viewBox="0 0 30 24">
          <path
            fill="currentColor"
            d="M1 4.5h5.4l3.2 9.6 3.1-9.6h4.6l3.1 9.6 3.2-9.6H29L22.6 20h-4.4L15 10.6 11.8 20H7.4z"
          />
        </svg>
      );
    case "slash":
      return (
        <svg {...common}>
          <defs>
            <mask id={`${uid}sl`}>
              <rect width="24" height="24" fill="#fff" />
              <path
                d="M16.2 7.6c-.9-1-2.3-1.6-4-1.6-2.2 0-3.8 1.1-3.8 2.8 0 1.8 1.6 2.4 3.8 2.9 2.3.5 3.9 1.2 3.9 3.1 0 1.8-1.7 3.1-4 3.1-1.8 0-3.3-.7-4.3-1.9"
                fill="none"
                stroke="#000"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </mask>
          </defs>
          <rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="currentColor" mask={`url(#${uid}sl)`} />
        </svg>
      );
    case "scribe":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.6" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <path
            d="M16.6 9.2A5.2 5.2 0 1 0 17 14.6M12 12h5.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      );
    case "knot":
      return (
        <svg {...common}>
          <path
            fill="currentColor"
            d="M12 1.5c2.7 2.8 2.7 5.8 0 8.6-2.7-2.8-2.7-5.8 0-8.6zm0 12.4c2.7 2.8 2.7 5.8 0 8.6-2.7-2.8-2.7-5.8 0-8.6zM1.5 12c2.8-2.7 5.8-2.7 8.6 0-2.8 2.7-5.8 2.7-8.6 0zm12.4 0c2.8-2.7 5.8-2.7 8.6 0-2.8 2.7-5.8 2.7-8.6 0z"
          />
        </svg>
      );
    case "venn":
      return (
        <svg {...common} viewBox="0 0 34 24">
          <path
            d="M10 3.5 18.5 12 10 20.5 1.5 12zM24 3.5 32.5 12 24 20.5 15.5 12z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path
            fill="currentColor"
            d="M20 3.5C11 3.6 4.5 8.4 4.5 15c0 1.8.5 3.4 1.4 4.6L3.6 22l1.1 1 2.3-2.3c1.3.9 2.9 1.4 4.6 1.4 6.6 0 9.6-7.6 8.4-18.6zM9 17.6c2.4-3.6 5-6.1 8.3-8.2-2.6 2.6-4.9 5.3-7.2 9z"
          />
        </svg>
      );
  }
}

/** Sanjeevani botanical canopy mark: leaves in a ring around a central point. */
export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg className={`ovs-svg ovs-brandmark ${className}`} viewBox="0 0 32 32" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          transform={`rotate(${i * 45} 16 16)`}
          d="M16 1.6c2.6 1.9 3.6 4.4 2.6 7.2-.6 1.6-1.6 2.4-2.6 2.8-1-.4-2-1.2-2.6-2.8-1-2.8 0-5.3 2.6-7.2z"
          fill="currentColor"
          opacity={i % 2 ? 0.55 : 1}
        />
      ))}
      <circle cx="16" cy="16" r="2.4" fill="currentColor" />
    </svg>
  );
}

export function Arrow() {
  return (
    <svg className="ovs-svg ovs-arrow" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M3 8h10M9 4l4 4-4 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A link button that leans smoothly toward the mouse pointer. */
export function Magnet({
  children,
  className,
  onClick,
  href,
  label,
}: {
  children: React.ReactNode;
  className: string;
  onClick?: (e: React.MouseEvent) => void;
  href?: string;
  label?: string;
}) {
  const ref = React.useRef<HTMLAnchorElement | null>(null);
  const target = href || "#contact";

  const move = (e: React.PointerEvent<HTMLAnchorElement>) => {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    gsap.to(el, {
      x: (e.clientX - r.left - r.width / 2) * 0.22,
      y: (e.clientY - r.top - r.height / 2) * 0.32,
      duration: 0.4,
      ease: "power3.out",
    });
  };
  const leave = () => {
    if (ref.current) gsap.to(ref.current, { x: 0, y: 0, duration: 0.8, ease: "elastic.out(1,0.45)" });
  };

  const isInternal = target.startsWith("/");
  if (isInternal) {
    return (
      <Link
        ref={ref}
        href={target}
        className={className}
        onClick={onClick}
        onPointerMove={move}
        onPointerLeave={leave}
        aria-label={label}
      >
        {children}
      </Link>
    );
  }
  return (
    <a
      ref={ref}
      href={target}
      className={className}
      onClick={onClick}
      onPointerMove={move}
      onPointerLeave={leave}
      aria-label={label}
    >
      {children}
    </a>
  );
}

/* -------------------------------------------------------------- word morph */

const NBSP = String.fromCharCode(160);
const CONDENSE = 0.8;

export function WordMorph({ words, still }: { words: string[]; still: boolean }) {
  const [i, setI] = React.useState(0);
  const box = React.useRef<HTMLSpanElement | null>(null);
  const word = React.useRef<HTMLSpanElement | null>(null);
  const paused = React.useRef(false);
  const first = React.useRef(true);

  useIso(() => {
    const b = box.current;
    const w = word.current;
    if (!b || !w) return;
    const width = w.offsetWidth * CONDENSE;
    if (first.current || still) {
      first.current = false;
      if (width > 0) b.style.width = `${width}px`;
      return;
    }
    const ctx = gsap.context(() => {
      if (width > 0) gsap.to(b, { width, duration: 0.7, ease: "expo.inOut" });
      gsap.fromTo(
        w.children,
        { yPercent: 105, rotateX: -80, opacity: 0, filter: "blur(6px)" },
        {
          yPercent: 0,
          rotateX: 0,
          opacity: 1,
          filter: "blur(0px)",
          duration: 0.9,
          stagger: 0.045,
          ease: "expo.out",
          delay: 0.12,
          clearProps: "filter",
        },
      );
    });
    return () => ctx.revert();
  }, [i, still]);

  React.useEffect(() => {
    if (still || words.length < 2) return;
    const t = window.setInterval(() => {
      const w = word.current;
      if (paused.current || !w || document.hidden) return;
      gsap.to(w.children, {
        yPercent: -105,
        rotateX: 80,
        opacity: 0,
        filter: "blur(6px)",
        duration: 0.45,
        stagger: 0.03,
        ease: "power3.in",
        onComplete: () => setI((v) => (v + 1) % words.length),
      });
    }, 3200);
    return () => window.clearInterval(t);
  }, [still, words.length]);

  React.useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (box.current && word.current) {
        const w = word.current.offsetWidth * CONDENSE;
        if (w > 0) box.current.style.width = `${w}px`;
      }
    });
    if (word.current) ro.observe(word.current);
    return () => ro.disconnect();
  }, [i]);

  return (
    <span
      className="ovs-morph"
      ref={box}
      onPointerEnter={() => (paused.current = true)}
      onPointerLeave={() => (paused.current = false)}
    >
      <span className="ovs-morph-word" ref={word} key={i}>
        {Array.from(words[i] || "").map((ch, k) => (
          <span key={k} className="ovs-ch">
            {ch === " " ? NBSP : ch}
          </span>
        ))}
      </span>
    </span>
  );
}

/* ---------------------------------------------------------- split & kicker */

export function Split({ text, className, as = "h2" }: { text: string; className?: string; as?: "h2" | "h3" | "p" }) {
  const Tag = as;
  const words = text.split(" ");
  return (
    <Tag className={className} data-split>
      {words.map((w, i) => (
        <React.Fragment key={i}>
          <span className="ovs-w">
            <span data-w>{w}</span>
          </span>
          {i < words.length - 1 ? " " : null}
        </React.Fragment>
      ))}
    </Tag>
  );
}

export function Kicker({ n, text }: { n: string; text: string }) {
  return (
    <p className="ovs-kicker" data-rv>
      <span className="ovs-kicker-n">( {n} )</span>
      <span>{text}</span>
    </p>
  );
}

/* ------------------------------------------------------------------ canopy */

export function Canopy({
  seed,
  scheme,
  palette,
  lazy,
  onReady,
  className,
}: {
  seed: number;
  scheme: OvsScheme;
  palette: OvsPalette;
  lazy?: boolean;
  onReady?: () => void;
  className?: string;
}) {
  const box = React.useRef<HTMLDivElement | null>(null);
  const sky = React.useRef<HTMLCanvasElement | null>(null);
  const layers = React.useRef<(HTMLCanvasElement | null)[]>([]);
  const ready = React.useRef(onReady);
  React.useEffect(() => {
    ready.current = onReady;
  }, [onReady]);

  React.useEffect(() => {
    const el = box.current;
    if (!el) return;
    let size = { w: 0, h: 0 };
    let job = 0;
    let alive = true;
    let seen = !lazy;
    let drawn = false;
    const draw = () => {
      cancelAnimationFrame(job);
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w < 2 || h < 2) return;
      size = { w, h };
      const work = [
        () => sky.current && drawSky(sky.current, w, h, scheme, seed),
        ...LAYERS.map((_, i) => () => {
          const cv = layers.current[i];
          if (cv && cv.parentElement) {
            drawLayer(cv, cv.parentElement.clientWidth, cv.parentElement.clientHeight, i, seed, palette, scheme);
          }
        }),
      ];
      let i = 0;
      const next = () => {
        if (!alive) return;
        try {
          work[i]();
        } catch {
          // Canvas fallback stays transparent over CSS sky gradient.
        }
        i++;
        if (i < work.length) job = requestAnimationFrame(next);
        else {
          drawn = true;
          el.setAttribute("data-drawn", "");
          ready.current?.();
        }
      };
      job = requestAnimationFrame(next);
    };

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (!seen) return;
            const w = el.clientWidth;
            const h = el.clientHeight;
            if (drawn && Math.abs(w - size.w) < 40 && Math.abs(h - size.h) < 140) return;
            draw();
          })
        : null;
    ro?.observe(el);

    let io: IntersectionObserver | null = null;
    if (lazy && typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (es) => {
          if (es.some((e) => e.isIntersecting) && !seen) {
            seen = true;
            draw();
          }
        },
        { rootMargin: "900px 0px" },
      );
      io.observe(el);
    } else {
      draw();
    }

    return () => {
      alive = false;
      cancelAnimationFrame(job);
      ro?.disconnect();
      io?.disconnect();
    };
  }, [seed, scheme, palette, lazy]);

  return (
    <div ref={box} className={`ovs-canopy ${className || ""}`} aria-hidden="true">
      <div className="ovs-skybox" data-sky>
        <canvas ref={sky} className="ovs-cv ovs-skycv" />
      </div>
      {LAYERS.map((_, i) => (
        <div key={i} className="ovs-layer" data-layer={i}>
          <div className="ovs-zoom" data-zoom={i}>
            <div className={`ovs-sway ovs-sway-${i}`}>
              <canvas
                ref={(c) => {
                  layers.current[i] = c;
                }}
                className="ovs-cv"
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function PhotoCanopy({
  src,
  season,
  scheme,
  turn,
  onReady,
  onFail,
}: {
  src: string;
  season: OvsSeason;
  scheme: OvsScheme;
  turn?: boolean;
  onReady?: () => void;
  onFail?: () => void;
}) {
  const box = React.useRef<HTMLDivElement | null>(null);
  const base = React.useRef<HTMLCanvasElement | null>(null);
  const fore = React.useRef<HTMLCanvasElement | null>(null);
  const cbs = React.useRef({ onReady, onFail });
  React.useEffect(() => {
    cbs.current = { onReady, onFail };
  }, [onReady, onFail]);
  const [portrait, setPortrait] = React.useState(false);

  React.useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setPortrait(el.clientHeight > el.clientWidth * 1.05));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  React.useEffect(() => {
    let alive = true;
    const img = document.createElement("img");
    img.decoding = "async";
    const paint = () => {
      const cv = base.current;
      const fv = fore.current;
      if (!cv || !fv) return;
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      if (!iw || !ih) throw new Error("empty image");
      const W = portrait ? ih : iw;
      const H = portrait ? iw : ih;
      cv.width = W;
      cv.height = H;
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("no 2d");
      ctx.save();
      if (portrait) {
        ctx.translate(W, 0);
        ctx.rotate(Math.PI / 2);
      }
      if (turn) {
        ctx.translate(iw, ih);
        ctx.rotate(Math.PI);
      }
      ctx.drawImage(img, 0, 0);
      ctx.restore();
      const dark = scheme === "dark";
      if (season !== "summer" || dark) {
        const data = ctx.getImageData(0, 0, W, H);
        const a = data.data;
        const px = [0, 0, 0];
        for (let y = 0; y < H; y++) {
          const yy = y / Math.max(1, H - 1);
          for (let x = 0; x < W; x++) {
            const o = (y * W + x) * 4;
            px[0] = a[o];
            px[1] = a[o + 1];
            px[2] = a[o + 2];
            gradePixel(px, yy, season, dark);
            a[o] = px[0];
            a[o + 1] = px[1];
            a[o + 2] = px[2];
          }
        }
        ctx.putImageData(data, 0, 0);
      }
      fv.width = Math.round(W / 2);
      fv.height = Math.round(H / 2);
      const f = fv.getContext("2d");
      if (f) {
        f.filter = "blur(7px)";
        f.drawImage(cv, 0, 0, fv.width, fv.height);
        f.filter = "none";
        f.globalCompositeOperation = "destination-in";
        const gr = f.createRadialGradient(
          fv.width / 2,
          fv.height / 2,
          Math.min(fv.width, fv.height) * 0.22,
          fv.width / 2,
          fv.height / 2,
          Math.max(fv.width, fv.height) * 0.62,
        );
        gr.addColorStop(0, "rgba(0,0,0,0)");
        gr.addColorStop(1, "rgba(0,0,0,1)");
        f.fillStyle = gr;
        f.fillRect(0, 0, fv.width, fv.height);
        f.globalCompositeOperation = "source-over";
      }
      box.current?.setAttribute("data-drawn", "");
    };
    img.onload = () => {
      if (!alive) return;
      try {
        paint();
        cbs.current.onReady?.();
      } catch {
        cbs.current.onFail?.();
      }
    };
    img.onerror = () => {
      if (alive) cbs.current.onFail?.();
    };
    img.src = src;
    return () => {
      alive = false;
      img.onload = null;
      img.onerror = null;
    };
  }, [src, season, scheme, turn, portrait]);

  return (
    <div ref={box} className="ovs-canopy ovs-photo" data-photo aria-hidden="true">
      <div className="ovs-layer" data-layer={0}>
        <div className="ovs-zoom" data-zoom={0}>
          <div className="ovs-sway ovs-sway-p">
            <canvas ref={base} className="ovs-cv ovs-pcv" />
          </div>
        </div>
      </div>
      <div className="ovs-layer ovs-fore" data-layer={1}>
        <div className="ovs-zoom" data-zoom={1}>
          <canvas ref={fore} className="ovs-cv ovs-pcv" />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------- service previews */

export function ServiceArt({ art }: { art?: OvsServiceArt }) {
  switch (art) {
    case "clock":
      return (
        <svg className="ovs-svg" viewBox="0 0 240 160" aria-hidden="true">
          <rect width="240" height="160" rx="14" fill="var(--ovs-card)" />
          <rect x="18" y="18" width="96" height="124" rx="10" fill="var(--ovs-accent)" />
          <circle cx="66" cy="80" r="30" fill="none" stroke="var(--ovs-soft)" strokeWidth="4" />
          <path d="M66 60v20l14 10" fill="none" stroke="var(--ovs-soft)" strokeWidth="4" strokeLinecap="round" />
          <rect x="128" y="22" width="92" height="14" rx="7" fill="var(--ovs-ink)" />
          <rect x="128" y="48" width="70" height="10" rx="5" fill="var(--ovs-line)" />
          <rect x="128" y="72" width="92" height="32" rx="8" fill="var(--ovs-mist)" />
          <rect x="136" y="84" width="60" height="8" rx="4" fill="var(--ovs-accent)" />
          <rect x="128" y="116" width="56" height="22" rx="11" fill="var(--ovs-soft)" />
        </svg>
      );
    case "extract":
      return (
        <svg className="ovs-svg" viewBox="0 0 240 160" aria-hidden="true">
          <rect width="240" height="160" rx="14" fill="#0f1a12" />
          {[
            [18, 86, "#c4dc52"],
            [36, 120, "#8fb7d9"],
            [18, 64, "#e6b765"],
            [52, 110, "#c4dc52"],
            [18, 96, "#d9e3cf"],
          ].map((r, i) => (
            <rect
              key={i}
              x={r[0] as number}
              y={24 + i * 18}
              width={r[1] as number}
              height="8"
              rx="4"
              fill={r[2] as string}
              opacity="0.88"
            />
          ))}
          <rect x="148" y="96" width="76" height="44" rx="10" fill="#1c2c1f" stroke="#c4dc52" strokeOpacity="0.4" />
          <polygon points="186,105 198,112 198,125 186,132 174,125 174,112" fill="none" stroke="#c4dc52" strokeWidth="2" />
        </svg>
      );
    case "profile":
      return (
        <svg className="ovs-svg" viewBox="0 0 240 160" aria-hidden="true">
          <rect width="240" height="160" rx="14" fill="var(--ovs-card)" />
          <rect x="16" y="16" width="84" height="128" rx="10" fill="var(--ovs-mist)" />
          <polygon points="58,52 78,64 78,86 58,98 38,86 38,64" fill="none" stroke="var(--ovs-accent)" strokeWidth="2.5" />
          <polygon points="58,52 78,40 94,50" fill="none" stroke="var(--ovs-ink)" strokeWidth="2" />
          <rect x="112" y="16" width="112" height="36" rx="8" fill="var(--ovs-mist)" />
          <rect x="122" y="28" width="60" height="8" rx="4" fill="var(--ovs-ink)" />
          <rect x="112" y="62" width="52" height="82" rx="8" fill="var(--ovs-soft)" />
          <rect x="172" y="62" width="52" height="82" rx="8" fill="var(--ovs-mist)" />
          <path d="M120 124c8-16 16-6 24-20s12-6 14-14" fill="none" stroke="var(--ovs-accent)" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="198" cy="102" r="16" fill="none" stroke="var(--ovs-accent)" strokeWidth="5" strokeDasharray="65 200" strokeLinecap="round" />
        </svg>
      );
    case "route":
      return (
        <svg className="ovs-svg" viewBox="0 0 240 160" aria-hidden="true">
          <rect width="240" height="160" rx="14" fill="var(--ovs-card)" />
          <rect x="16" y="16" width="208" height="128" rx="10" fill="var(--ovs-mist)" />
          <circle cx="52" cy="80" r="16" fill="var(--ovs-accent)" />
          <path d="M68 80h26M94 80l18-28h24M94 80l18 28h24" fill="none" stroke="var(--ovs-ink)" strokeWidth="2" strokeLinecap="round" />
          <circle cx="150" cy="52" r="12" fill="var(--ovs-soft)" stroke="var(--ovs-accent)" strokeWidth="2" />
          <circle cx="150" cy="108" r="12" fill="var(--ovs-soft)" stroke="var(--ovs-accent)" strokeWidth="2" />
          <path d="M162 52h22M162 108h22" fill="none" stroke="var(--ovs-ink)" strokeWidth="2" strokeLinecap="round" />
          <rect x="186" y="42" width="24" height="20" rx="5" fill="var(--ovs-ink)" />
          <rect x="186" y="98" width="24" height="20" rx="5" fill="var(--ovs-ink)" />
        </svg>
      );
    default:
      return (
        <svg className="ovs-svg" viewBox="0 0 240 160" aria-hidden="true">
          <rect width="240" height="160" rx="14" fill="var(--ovs-card)" />
          <rect x="16" y="16" width="76" height="22" rx="11" fill="var(--ovs-ink)" />
          <rect x="100" y="16" width="54" height="22" rx="11" fill="none" stroke="var(--ovs-ink)" strokeWidth="1.5" />
          <rect x="162" y="16" width="62" height="22" rx="11" fill="var(--ovs-accent)" />
          <rect x="16" y="54" width="208" height="42" rx="10" fill="var(--ovs-mist)" />
          <rect x="28" y="68" width="90" height="8" rx="4" fill="var(--ovs-ink)" />
          <rect x="28" y="80" width="144" height="6" rx="3" fill="var(--ovs-line)" />
          <rect x="16" y="106" width="208" height="38" rx="10" fill="var(--ovs-soft)" />
          <rect x="28" y="121" width="110" height="8" rx="4" fill="#10150d" />
        </svg>
      );
  }
}

/* -------------------------------------------------------------- case mocks */

export function CaseMock({ kind, label }: { kind: OvsCaseMockKind; label: string }) {
  return (
    <div className="ovs-mock" data-mock>
      <div className="ovs-mk-bar">
        <i />
        <i />
        <i />
        <span>{label}</span>
      </div>
      <div className="ovs-mk-body">
        <div className="ovs-mk-side">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} data-on={i === 1 ? "" : undefined} />
          ))}
        </div>
        {kind === "section3d" ? (
          <div className="ovs-mk-main">
            <p className="ovs-mk-sm">Section 3(d) comparison</p>
            <p className="ovs-mk-h">Imatinib mesylate (beta polymorph)</p>
            <div className="ovs-mk-chips">
              <span>Known drug match</span>
              <span>Efficacy proof needed</span>
            </div>
            {[88, 72, 60].map((w, i) => (
              <span className="ovs-mk-line" key={i} style={{ width: `${w}%` }} />
            ))}
          </div>
        ) : kind === "clock" ? (
          <div className="ovs-mk-main">
            <div className="ovs-mk-kpis">
              {[
                ["Grace period", "0 days"],
                ["Foreign", "Lost"],
                ["Fallback", "Route"],
              ].map((k) => (
                <div key={k[0]}>
                  <span>{k[0]}</span>
                  <b>{k[1]}</b>
                </div>
              ))}
            </div>
            <div className="ovs-bubble">Journal article published 8 months prior.</div>
            <div className="ovs-bubble ovs-bubble-me">Check synthetic process claims instead.</div>
          </div>
        ) : kind === "route" ? (
          <div className="ovs-mk-main">
            <div className="ovs-mk-kpis">
              {[
                ["Linear steps", "4"],
                ["Previous", "7"],
                ["Stock", "Ready"],
              ].map((k) => (
                <div key={k[0]}>
                  <span>{k[0]}</span>
                  <b>{k[1]}</b>
                </div>
              ))}
            </div>
            <svg className="ovs-svg ovs-mk-chart" viewBox="0 0 300 110" preserveAspectRatio="none" aria-hidden="true">
              <path
                d="M0 90 C 30 84, 50 70, 80 74 S 130 50, 160 54 S 210 30, 240 28 S 280 14, 300 10 V110 H0z"
                fill="var(--ovs-soft)"
                opacity="0.5"
              />
              <path
                d="M0 90 C 30 84, 50 70, 80 74 S 130 50, 160 54 S 210 30, 240 28 S 280 14, 300 10"
                fill="none"
                stroke="var(--ovs-accent)"
                strokeWidth="2.5"
              />
            </svg>
          </div>
        ) : (
          <div className="ovs-mk-main">
            <p className="ovs-mk-sm">Patents Act s.31 review</p>
            <p className="ovs-mk-h">Learned society presentation</p>
            <div className="ovs-mk-chips">
              <span>12 mo India window</span>
              <span>Agent verification</span>
            </div>
            {[90, 74, 58].map((w, i) => (
              <span className="ovs-mk-line" key={i} style={{ width: `${w}%` }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- the tree */

export function GrowingTree({ seed = 7 }: { seed?: number }) {
  const crown = React.useMemo(() => {
    const r = mulberry32(seed + 404);
    return Array.from({ length: 46 }, () => {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r());
      return { x: 182 + Math.cos(a) * d * 128, y: 132 + Math.sin(a) * d * 86, r: 10 + r() * 16, l: r() };
    });
  }, [seed]);
  const tips = [
    [
      [96, 332],
      [262, 306],
    ],
    [
      [70, 214],
      [292, 186],
      [122, 270],
    ],
  ];
  return (
    <svg className="ovs-svg ovs-tree" viewBox="0 0 360 540" aria-hidden="true">
      <circle data-sun cx="300" cy="70" r="26" fill="var(--ovs-soft)" opacity="0.8" />
      <ellipse cx="180" cy="508" rx="130" ry="12" fill="var(--ovs-line)" />
      <g fill="none" stroke="var(--ovs-bark)" strokeLinecap="round">
        <path data-grow="0" pathLength={1} strokeWidth="9" d="M180 506 C 176 440, 188 380, 180 320 S 172 200, 182 120" />
        <path data-grow="1" pathLength={1} strokeWidth="4.5" d="M181 386 C 152 366, 122 354, 96 332" />
        <path data-grow="1" pathLength={1} strokeWidth="4.5" d="M180 356 C 210 340, 238 326, 262 306" />
        <path data-grow="2" pathLength={1} strokeWidth="3.5" d="M178 262 C 140 244, 104 238, 70 214" />
        <path data-grow="2" pathLength={1} strokeWidth="3.5" d="M182 232 C 220 216, 262 208, 292 186" />
        <path data-grow="2" pathLength={1} strokeWidth="3" d="M180 300 C 160 292, 140 286, 122 270" />
      </g>
      <g data-leaves="0">
        <path d="M180 470c-18-2-30-12-32-26 16 0 28 8 32 26z" fill="var(--ovs-accent)" />
        <path d="M181 462c16-6 30-4 38 8-14 6-28 4-38-8z" fill="var(--ovs-soft)" />
      </g>
      {tips.map((set, s) => (
        <g data-leaves={s + 1} key={s}>
          {set.map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r="17" fill="var(--ovs-accent)" />
              <circle cx={x + 9} cy={y - 8} r="12" fill="var(--ovs-soft)" />
              <circle cx={x - 10} cy={y - 5} r="9" fill="var(--ovs-leaf2)" />
            </g>
          ))}
        </g>
      ))}
      <g data-leaves="3">
        {crown.map((c, i) => (
          <circle
            key={i}
            cx={c.x}
            cy={c.y}
            r={c.r}
            fill={c.l > 0.66 ? "var(--ovs-soft)" : c.l > 0.33 ? "var(--ovs-leaf2)" : "var(--ovs-accent)"}
            opacity={0.82 + c.l * 0.18}
          />
        ))}
      </g>
    </svg>
  );
}

/* ----------------------------------------------------------- rolling clock */

export function LocalClock({ timeZone = "Asia/Kolkata" }: { timeZone?: string }) {
  const [t, setT] = React.useState("");
  React.useEffect(() => {
    let f: Intl.DateTimeFormat;
    try {
      f = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });
    } catch {
      f = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
    }
    const tick = () => setT(f.format(new Date()));
    const rafId = requestAnimationFrame(tick);
    const id = window.setInterval(tick, 15000);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearInterval(id);
    };
  }, [timeZone]);
  return <time className="tabular-nums">{t || "--:--"}</time>;
}
