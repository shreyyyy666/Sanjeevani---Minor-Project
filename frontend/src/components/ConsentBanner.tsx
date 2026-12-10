"use client";

import { GoogleAnalytics } from "@next/third-parties/google";
import Link from "next/link";
import { useEffect, useState } from "react";

const KEY = "sanjeevani-analytics-consent";
const RESET_EVENT = "sanjeevani:consent-reset";
type Choice = "granted" | "denied";

function readChoice(): Choice | null {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null; // storage blocked: ask again, never assume consent
  }
}

function saveChoice(choice: Choice) {
  try {
    window.localStorage.setItem(KEY, choice);
  } catch {
    // Storage blocked. The choice holds for this visit only.
  }
}

/**
 * Analytics load only after an explicit yes (DPDP Act). Accept and Decline
 * look the same: neither is styled as the primary button, so there's no nudge.
 */
export function ConsentBanner({ gaId }: { gaId: string | undefined }) {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Storage can only be read on the client; nothing renders on the server.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChoice(readChoice());
    setReady(true);
    const reopen = () => setChoice(null);
    window.addEventListener(RESET_EVENT, reopen);
    return () => window.removeEventListener(RESET_EVENT, reopen);
  }, []);

  if (!gaId) return null;

  function decide(next: Choice) {
    saveChoice(next);
    setChoice(next);
  }

  const choiceButton =
    "button-sm rounded-lg border border-rule bg-cream-raised-2 px-3 py-2 text-ink transition-colors duration-300 ease-base hover:border-teal";

  return (
    <>
      {choice === "granted" && (
        <span data-analytics hidden>
          <GoogleAnalytics gaId={gaId} />
        </span>
      )}

      {ready && choice === null && (
        <section
          role="region"
          aria-label="Cookies and analytics"
          className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-xl rounded-2xl border border-rule bg-cream-raised p-4 md:inset-x-auto md:right-6"
        >
          <p className="body-6">
            We&apos;d like to count page visits with Google Analytics. It never sees what you type into the checker.{" "}
            <Link href="/privacy">Privacy policy</Link>
          </p>
          <div className="mt-4 flex gap-3">
            <button type="button" onClick={() => decide("granted")} className={choiceButton}>
              Accept analytics
            </button>
            <button type="button" onClick={() => decide("denied")} className={choiceButton}>
              Decline
            </button>
          </div>
        </section>
      )}
    </>
  );
}

/**
 * Lets a visitor change their mind later (content audit, 17): clears the
 * stored choice, unloads analytics on the next render and reopens the banner.
 */
export function CookieSettingsButton({ className = "" }: { className?: string }) {
  function reset() {
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      // Storage blocked: nothing stored to clear.
    }
    window.dispatchEvent(new Event(RESET_EVENT));
  }
  return (
    <button type="button" onClick={reset} className={`body-6 underline underline-offset-4 ${className}`}>
      Cookie settings
    </button>
  );
}
