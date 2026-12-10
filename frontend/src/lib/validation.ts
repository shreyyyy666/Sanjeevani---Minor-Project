import { DISCLOSURE_KINDS, type DisclosureKind } from "@/lib/deadline";

export type Validation<T> =
  | { ok: true; value: T }
  | { ok: false; field: string; message: string; spam?: boolean };

export interface ClockRequest {
  disclosure: DisclosureKind;
  disclosure_date?: string;
  provisional_filed_on?: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date in YYYY-MM-DD form. Rejects 2026-02-31. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const year = Number(value.slice(0, 4));
  // Patents filed before 1900 or after 2100 are not questions we can answer (L3).
  if (year < 1900 || year > 2100) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

const DISCLOSURE_VALUES = DISCLOSURE_KINDS.map((d) => d.value) as readonly string[];

/**
 * Validate a deadline request. Only known fields are copied into the result,
 * so nothing unexpected is ever forwarded to the backend.
 */
export function validateClockRequest(input: unknown): Validation<ClockRequest> {
  if (typeof input !== "object" || input === null) {
    return { ok: false, field: "body", message: "Send the form again; it arrived empty." };
  }
  const data = input as Record<string, unknown>;

  if (typeof data.disclosure !== "string" || !DISCLOSURE_VALUES.includes(data.disclosure)) {
    return {
      ok: false,
      field: "disclosure",
      message: "Choose what has been published, or 'Nothing public yet'.",
    };
  }

  const value: ClockRequest = { disclosure: data.disclosure as DisclosureKind };

  for (const key of ["disclosure_date", "provisional_filed_on"] as const) {
    const raw = data[key];
    if (raw === undefined || raw === null || raw === "") continue;
    if (!isIsoDate(raw)) {
      return { ok: false, field: key, message: "Enter a real date, for example 20 June 2026." };
    }
    value[key] = raw;
  }

  return { ok: true, value };
}

export interface PilotRequest {
  name: string;
  email: string;
  institution: string;
  role: string;
  message: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ROLES = ["tech_transfer", "researcher", "patent_agent", "other"];

const LIMITS: Record<keyof PilotRequest, number> = {
  name: 200,
  email: 254,
  institution: 200,
  role: 40,
  message: 2000,
};

export function validatePilotRequest(input: Record<string, unknown>): Validation<PilotRequest> {
  // Honeypot: a hidden field people never see, so only bots fill it.
  if (typeof input.website === "string" && input.website.trim() !== "") {
    return { ok: false, field: "website", message: "", spam: true };
  }

  const get = (key: keyof PilotRequest) =>
    typeof input[key] === "string" ? (input[key] as string).trim() : "";

  const value: PilotRequest = {
    name: get("name"),
    email: get("email"),
    institution: get("institution"),
    role: get("role"),
    message: get("message"),
  };

  for (const key of Object.keys(LIMITS) as (keyof PilotRequest)[]) {
    if (value[key].length > LIMITS[key]) {
      return { ok: false, field: key, message: `Keep this under ${LIMITS[key]} characters.` };
    }
  }
  if (!value.name) return { ok: false, field: "name", message: "Add your name so we know who to reply to." };
  if (!EMAIL.test(value.email)) {
    return { ok: false, field: "email", message: "Enter an email like name@university.ac.in." };
  }
  if (!value.institution) {
    return { ok: false, field: "institution", message: "Add your institution's name." };
  }
  if (!ROLES.includes(value.role)) {
    return { ok: false, field: "role", message: "Choose the role closest to yours." };
  }

  return { ok: true, value };
}
