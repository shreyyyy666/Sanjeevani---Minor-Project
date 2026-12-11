"use client";

import * as React from "react";
import Link from "next/link";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { LocalClock } from "@/components/canopy/CanopyArt";
import { CookieSettingsButton } from "@/components/ConsentBanner";
import { PAGES, SITE, type PageKey } from "@/lib/site";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

const GROUPS: { heading: string; links: PageKey[] }[] = [
  { heading: "Product", links: ["workspace", "check", "howItWorks", "pilot"] },
  { heading: "Learn", links: ["caseStudies", "faq"] },
  { heading: "Legal", links: ["privacy", "terms"] },
];

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

/**
 * Overstory dark forest footer with research updates input, 3 navigation groups,
 * live Bengaluru clock, full-width rising Sanjeevani wordmark, and back-to-top button.
 */
export function SiteFooter() {
  const uid = "ft" + React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const wordmarkRef = React.useRef<HTMLDivElement | null>(null);
  const [mail, setMail] = React.useState("");
  const [mailState, setMailState] = React.useState<"idle" | "done" | "invalid">("idle");

  React.useEffect(() => {
    const wm = wordmarkRef.current;
    if (!wm) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        wm.querySelectorAll("span"),
        { yPercent: 105 },
        {
          yPercent: 0,
          duration: 1.4,
          stagger: 0.045,
          ease: "expo.out",
          scrollTrigger: { trigger: wm, start: "top 98%", once: true },
        },
      );
    });
    return () => ctx.revert();
  }, []);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isEmail(mail)) {
      setMailState("invalid");
      return;
    }
    setMailState("done");
    setMail("");
  }

  function backToTop() {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }

  return (
    <footer className="ovs-foot pb-16 md:pb-0">
      <div className="ovs-wrap">
        <div className="ovs-foot-top">
          <form className="ovs-news" onSubmit={onSubmit} noValidate>
            <label htmlFor={`${uid}mail`}>
              Indian patent law notes and release updates. Write to join our TTO pilot list.
            </label>
            <div className="ovs-news-row">
              <input
                id={`${uid}mail`}
                type="email"
                autoComplete="email"
                placeholder="name@university.ac.in"
                value={mail}
                onChange={(e) => {
                  setMail(e.target.value);
                  if (mailState !== "idle") setMailState("idle");
                }}
                aria-invalid={mailState === "invalid"}
                aria-describedby={`${uid}msg`}
              />
              <button type="submit" className="ovs-btn ovs-btn-lime">
                Continue
              </button>
            </div>
            <p id={`${uid}msg`} className="ovs-news-msg" aria-live="polite" data-state={mailState}>
              {mailState === "invalid" ? (
                "Enter an email like name@university.ac.in."
              ) : mailState === "done" ? (
                <>
                  Email noted. Complete your institutional request on the{" "}
                  <Link href="/pilot" className="underline text-soft">
                    pilot sign up page
                  </Link>
                  .
                </>
              ) : (
                "A search aid for patent agents and researchers. Not legal advice."
              )}
            </p>
          </form>

          <div className="ovs-foot-cols">
            {GROUPS.map((group) => (
              <nav key={group.heading} aria-label={group.heading}>
                <h2>{group.heading}</h2>
                <ul>
                  {group.links.map((key) => (
                    <li key={key}>
                      <Link href={PAGES[key].path}>{PAGES[key].label}</Link>
                    </li>
                  ))}
                  {group.heading === "Legal" && process.env.NEXT_PUBLIC_GA_ID && (
                    <li>
                      <CookieSettingsButton className="text-left" />
                    </li>
                  )}
                </ul>
              </nav>
            ))}
            <div>
              <p>{SITE.organisation.locality}</p>
              <ul>
                <li className="ovs-clock">
                  <i aria-hidden="true" />
                  <LocalClock timeZone="Asia/Kolkata" />
                </li>
                <li>
                  <a href={`mailto:${SITE.organisation.email}`}>{SITE.organisation.email}</a>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div ref={wordmarkRef} className="ovs-wordmark" data-wordmark aria-hidden="true">
        {Array.from(SITE.name).map((ch, i) => (
          <span key={i}>{ch}</span>
        ))}
      </div>

      <div className="ovs-wrap ovs-foot-bottom">
        <span>
          © 2026 {SITE.organisation.legalName}. Data stays in India.
        </span>
        <span>{SITE.responsePromise.deadline}.</span>
        <button type="button" className="ovs-top" onClick={backToTop}>
          Back to the canopy
          <svg className="ovs-svg ovs-arrow" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M8 13V3M4 7l4-4 4 4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </footer>
  );
}
