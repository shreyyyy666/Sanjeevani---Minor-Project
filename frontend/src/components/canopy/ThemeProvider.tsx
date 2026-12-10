"use client";

import * as React from "react";

import { SEASONS, type OvsScheme, type OvsSeason } from "@/lib/canopy-engine";

const SCHEME_KEY = "sanjeevani-scheme";

interface ThemeContextValue {
  scheme: OvsScheme;
  season: OvsSeason;
  setScheme: (next: OvsScheme) => void;
  toggleScheme: () => void;
  setSeason: (next: OvsSeason) => void;
  hasHero: boolean;
  setHasHero: (v: boolean) => void;
  menuOpen: boolean;
  setMenuOpen: (v: boolean) => void;
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

function readStoredScheme(): OvsScheme | null {
  try {
    const raw = window.localStorage.getItem(SCHEME_KEY);
    return raw === "light" || raw === "dark" ? raw : null;
  } catch {
    return null;
  }
}

function readPreferredScheme(): OvsScheme {
  if (typeof window === "undefined") return "light";
  const stored = readStoredScheme();
  if (stored) return stored;
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function saveStoredScheme(scheme: OvsScheme): void {
  try {
    window.localStorage.setItem(SCHEME_KEY, scheme);
  } catch {
    // Storage blocked in private contexts.
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("sanjeevani-scheme-change"));
  }
}

function subscribeScheme(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  window.addEventListener("sanjeevani-scheme-change", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  mq?.addEventListener?.("change", onStoreChange);
  return () => {
    window.removeEventListener("sanjeevani-scheme-change", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
    mq?.removeEventListener?.("change", onStoreChange);
  };
}

/**
 * Provides Overstory daylight/dusk theme state, hero scroll header transitions,
 * and shared `.ovs-root` CSS attributes across the entire Sanjeevani app.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const scheme = React.useSyncExternalStore<OvsScheme>(subscribeScheme, readPreferredScheme, () => "light");
  const [season, setSeason] = React.useState<OvsSeason>("summer");
  const [hasHero, setHasHero] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);
  const [navHide, setNavHide] = React.useState(false);

  React.useEffect(() => {
    const el = document.documentElement;
    el.dataset.scheme = scheme;
    el.dataset.season = season;
    el.classList.toggle("dark", scheme === "dark");
  }, [scheme, season]);

  React.useEffect(() => {
    let last = window.scrollY;
    let raf = 0;
    const update = () => {
      const y = window.scrollY;
      setScrolled(y > 40);
      if (menuOpen) {
        setNavHide(false);
      } else if (y > last + 4 && y > 400) {
        setNavHide(true);
      } else if (y < last - 4 || y <= 400) {
        setNavHide(false);
      }
      last = y;
    };
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    raf = requestAnimationFrame(update);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [menuOpen]);

  const setScheme = React.useCallback((next: OvsScheme) => {
    saveStoredScheme(next);
  }, []);

  const toggleScheme = React.useCallback(() => {
    const next: OvsScheme = readPreferredScheme() === "dark" ? "light" : "dark";
    saveStoredScheme(next);
  }, []);

  const pal = SEASONS[season];
  const style = React.useMemo(
    () =>
      ({
        "--ovs-accent": pal.accent,
        "--ovs-soft": pal.soft,
      }) as React.CSSProperties,
    [pal],
  );

  const solid = !hasHero || scrolled;

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      scheme,
      season,
      setScheme,
      toggleScheme,
      setSeason,
      hasHero,
      setHasHero,
      menuOpen,
      setMenuOpen,
    }),
    [scheme, season, setScheme, toggleScheme, hasHero, menuOpen],
  );

  return (
    <ThemeContext.Provider value={value}>
      <div
        className="ovs-root flex min-h-dvh flex-col"
        data-scheme={scheme}
        data-season={season}
        data-photo={hasHero ? "" : undefined}
        data-solid={solid ? "" : undefined}
        data-navhide={navHide ? "" : undefined}
        data-menu={menuOpen ? "" : undefined}
        style={style}
      >
        {children}
      </div>
    </ThemeContext.Provider>
  );
}

const FALLBACK_THEME: ThemeContextValue = {
  scheme: "light",
  season: "summer",
  setScheme: () => {},
  toggleScheme: () => {},
  setSeason: () => {},
  hasHero: false,
  setHasHero: () => {},
  menuOpen: false,
  setMenuOpen: () => {},
};

export function useTheme(): ThemeContextValue {
  return React.useContext(ThemeContext) ?? FALLBACK_THEME;
}
