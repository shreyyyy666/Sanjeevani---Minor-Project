/**
 * Types and formatting for the disclosure clock.
 *
 * The legal logic lives only in the backend (backend/app/legal/clock.py).
 * This file never decides a deadline; it validates and formats what the
 * backend returns, so there is one source of truth for the law.
 */

export const DISCLOSURE_KINDS = [
  { value: "not_yet_disclosed", label: "Nothing public yet" },
  { value: "journal_article", label: "Journal article" },
  { value: "preprint", label: "Preprint" },
  { value: "conference_poster", label: "Conference poster" },
  { value: "conference_talk", label: "Conference talk" },
  { value: "thesis", label: "Thesis" },
  { value: "learned_society_paper", label: "Paper read before a learned society" },
  { value: "notified_exhibition", label: "Exhibition notified by the government" },
  { value: "public_trial", label: "Public trial use" },
] as const;

export type DisclosureKind = (typeof DISCLOSURE_KINDS)[number]["value"];

export const URGENCIES = ["safe", "act_now", "grace_running", "india_only", "likely_lost"] as const;
export type Urgency = (typeof URGENCIES)[number];

export interface ClockResult {
  urgency: Urgency;
  indiaDeadline: string | null;
  daysRemaining: number | null;
  foreignRightsAvailable: boolean;
  recommendedAction: string;
  caveats: string[];
}

const URGENCY_TEXT: Record<Urgency, string> = {
  safe: "You have time",
  act_now: "Act now",
  grace_running: "Grace period running",
  india_only: "India only",
  likely_lost: "Compound novelty likely lost",
};

export function describeUrgency(urgency: Urgency): string {
  return URGENCY_TEXT[urgency];
}

/** Urgencies that call for the strong (filled) treatment rather than an outline. */
export function isSevere(urgency: Urgency): boolean {
  return urgency === "act_now" || urgency === "likely_lost" || urgency === "grace_running";
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function formatDeadline(isoDate: string): string {
  return DATE_FORMAT.format(new Date(`${isoDate}T00:00:00Z`));
}

export function formatDays(days: number): string {
  if (days < 0) {
    const past = Math.abs(days);
    return `passed ${past} ${past === 1 ? "day" : "days"} ago`;
  }
  return `${days} ${days === 1 ? "day" : "days"}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Validate the backend's snake_case response into a ClockResult.
 * Throws on anything unexpected rather than rendering half a deadline.
 */
export function parseClockResponse(body: unknown): ClockResult {
  if (!isRecord(body)) throw new Error("Clock response was not an object");

  const urgency = body.urgency;
  if (typeof urgency !== "string" || !(URGENCIES as readonly string[]).includes(urgency)) {
    throw new Error("Clock response had an unknown urgency");
  }
  if (typeof body.recommended_action !== "string") {
    throw new Error("Clock response had no recommended action");
  }

  const deadline = body.india_deadline;
  const days = body.days_remaining;
  return {
    urgency: urgency as Urgency,
    indiaDeadline: typeof deadline === "string" ? deadline : null,
    daysRemaining: typeof days === "number" ? days : null,
    foreignRightsAvailable: body.foreign_rights_available === true,
    recommendedAction: body.recommended_action,
    caveats: Array.isArray(body.caveats)
      ? body.caveats.filter((c): c is string => typeof c === "string")
      : [],
  };
}
