"use client";

import { useId, useState } from "react";

import { SITE } from "@/lib/site";
import { validatePilotRequest } from "@/lib/validation";

const SERVER_ERRORS = new Map<string, string>([
  [
    "delivery",
    `Your request didn't reach us. Try again, or email ${SITE.organisation.email} and we'll set it up by hand.`,
  ],
  ["too_long", "That was longer than we can accept. Shorten the message and try again."],
  ["name", "Add your name so we know who to reply to."],
  ["email", "Enter an email like name@university.ac.in."],
  ["institution", "Add your institution's name."],
  ["role", "Choose the role closest to yours."],
]);

type Field = "name" | "email" | "institution" | "role";

const VALID_STAND_INS = {
  name: "x",
  email: "x@example.org",
  institution: "x",
  role: "other",
  message: "",
  website: "",
};

/**
 * Pilot sign up. A plain form post, so it works without JavaScript. With
 * JavaScript, fields validate on blur and errors clear as soon as fixed.
 */
export function PilotForm({ error }: { error?: string }) {
  const id = useId();
  const [values, setValues] = useState({ name: "", email: "", institution: "", role: "", message: "" });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [submitting, setSubmitting] = useState(false);

  function fieldError(field: Field): string | null {
    if (!touched[field]) return null;
    // Validate this field alone, so an empty name never hides an email error.
    const result = validatePilotRequest({ ...VALID_STAND_INS, [field]: values[field] });
    return !result.ok && result.field === field ? result.message : null;
  }

  // A Map lookup, so a crafted ?error=__proto__ can't reach Object.prototype.
  const serverError = error ? (SERVER_ERRORS.get(error) ?? SERVER_ERRORS.get("delivery")) : null;

  function bind(field: Field) {
    const message = fieldError(field);
    return {
      id: `${id}-${field}`,
      name: field,
      value: values[field],
      onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [field]: e.target.value })),
      onBlur: () => setTouched((t) => ({ ...t, [field]: true })),
      "aria-invalid": message ? (true as const) : undefined,
      "aria-describedby": message ? `${id}-${field}-error` : undefined,
      className: "field body-3",
    };
  }

  // A render helper, not a component: declaring a component inside render
  // would remount it on every keystroke.
  function errorText(field: Field) {
    const message = fieldError(field);
    return message ? (
      <p id={`${id}-${field}-error`} className="body-4 text-pink-deep">
        {message}
      </p>
    ) : null;
  }

  return (
    <form
      action="/api/pilot"
      method="post"
      aria-label="Join the pilot"
      className="card relative grid gap-6"
      onSubmit={() => setSubmitting(true)}
    >
      {serverError && (
        <p role="alert" className="alert body-3">
          {serverError}
        </p>
      )}

      <div className="grid gap-2">
        <label htmlFor={`${id}-name`} className="title-3">
          Your name
        </label>
        <input {...bind("name")} autoComplete="name" required maxLength={200} />
        {errorText("name")}
      </div>

      <div className="grid gap-2">
        <label htmlFor={`${id}-email`} className="title-3">
          Work email
        </label>
        <input {...bind("email")} type="email" autoComplete="email" inputMode="email" required maxLength={254} />
        {errorText("email")}
      </div>

      <div className="grid gap-2">
        <label htmlFor={`${id}-institution`} className="title-3">
          Institution
        </label>
        <input {...bind("institution")} autoComplete="organization" required maxLength={200} />
        {errorText("institution")}
      </div>

      <div className="grid gap-2">
        <label htmlFor={`${id}-role`} className="title-3">
          Your role
        </label>
        <select {...bind("role")} required>
          <option value="" disabled>
            Choose one
          </option>
          <option value="tech_transfer">Technology transfer office</option>
          <option value="researcher">Researcher or principal investigator</option>
          <option value="patent_agent">Patent agent</option>
          <option value="other">Something else</option>
        </select>
        {errorText("role")}
      </div>

      <div className="grid gap-2">
        <label htmlFor={`${id}-message`} className="title-3">
          Anything we should know? <span className="body-3">(optional)</span>
        </label>
        <textarea
          id={`${id}-message`}
          name="message"
          rows={4}
          maxLength={2000}
          className="field body-3"
          value={values.message}
          onChange={(e) => setValues((v) => ({ ...v, message: e.target.value }))}
        />
        <p className="caption-2">Don&apos;t include unpublished results here. We&apos;ll ask for those securely.</p>
      </div>

      {/* Honeypot: invisible to people and screen readers, filled only by bots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
        <label htmlFor={`${id}-website`}>Leave this empty</label>
        <input id={`${id}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <button type="submit" className="btn-primary justify-self-start" disabled={submitting} aria-busy={submitting}>
        {submitting ? "Sending your request…" : "Request a pilot place"}
      </button>
    </form>
  );
}
