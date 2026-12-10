"use client";

import { useId, useState, type FormEvent } from "react";

import {
  DISCLOSURE_KINDS,
  describeUrgency,
  formatDays,
  formatDeadline,
  isSevere,
  type ClockResult,
  type DisclosureKind,
} from "@/lib/deadline";

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; result: ClockResult }
  | { status: "error"; message: string };

const NETWORK_ERROR =
  "We couldn't reach the server. Check your connection and try again; what you entered is still here.";
// The server answered, so the connection is fine: don't blame it (motion audit, 13).
const SERVER_ERROR = "The deadline service failed on our side. Try again in a minute; what you entered is still here.";

/**
 * The deadline checker: the page's single primary action. Legal logic lives
 * in the backend; this collects input and shows the answer.
 */
export function DeadlineChecker() {
  const id = useId();
  const [disclosure, setDisclosure] = useState<DisclosureKind>("not_yet_disclosed");
  const [date, setDate] = useState("");
  const [state, setState] = useState<State>({ status: "idle" });

  const needsDate = disclosure !== "not_yet_disclosed";
  const loading = state.status === "loading";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setState({ status: "loading" });

    const body: Record<string, string> = { disclosure };
    if (needsDate && date) body.disclosure_date = date;

    try {
      const response = await fetch("/api/clock", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setState({ status: "error", message: typeof data.error === "string" ? data.error : SERVER_ERROR });
        return;
      }
      setState({ status: "done", result: data as ClockResult });
    } catch {
      setState({ status: "error", message: NETWORK_ERROR });
    }
  }

  return (
    <div className="card">
      <form onSubmit={onSubmit} noValidate className="grid gap-4" aria-describedby={`${id}-help`}>
        <p id={`${id}-help`} className="caption-2">
          No account and no upload. The answer takes a few seconds.
        </p>

        <div className="grid gap-2">
          <label htmlFor={`${id}-kind`} className="title-3">
            What has been made public?
          </label>
          <select
            id={`${id}-kind`}
            className="field body-3"
            value={disclosure}
            onChange={(e) => setDisclosure(e.target.value as DisclosureKind)}
          >
            {DISCLOSURE_KINDS.map((kind) => (
              <option key={kind.value} value={kind.value}>
                {kind.label}
              </option>
            ))}
          </select>
        </div>

        {needsDate && (
          <div className="grid gap-2">
            <label htmlFor={`${id}-date`} className="title-3">
              When was it, or when will it be?
            </label>
            <input
              id={`${id}-date`}
              type="date"
              className="field body-3 tabular-nums"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-describedby={`${id}-date-hint`}
            />
            <p id={`${id}-date-hint`} className="caption-2">
              A future date works too, if you know when the paper goes out.
            </p>
          </div>
        )}

        <button type="submit" className="btn-primary w-full sm:w-auto sm:justify-self-start" disabled={loading} aria-busy={loading}>
          {loading ? "Checking your deadline…" : "Check my deadline"}
        </button>
      </form>

      {state.status === "error" && (
        <p role="alert" className="alert body-3 mt-4">
          {state.message}
        </p>
      )}

      {loading && <ResultSkeleton />}

      <div role="status" aria-live="polite" className={state.status === "done" ? "mt-6" : "sr-only"}>
        {state.status === "done" && <Result result={state.result} />}
      </div>
    </div>
  );
}

/**
 * Shaped like the real result (badge and date, the two facts, a two line
 * action, the caveat) so the layout doesn't jump when it lands.
 */
function ResultSkeleton() {
  return (
    <div data-testid="result-skeleton" aria-hidden="true" className="rule-top mt-6 grid gap-4 pt-6">
      <div className="flex items-center gap-4">
        <div className="skeleton h-8 w-24" />
        <div className="skeleton h-8 w-48" />
      </div>
      <div className="flex gap-6">
        <div className="skeleton h-6 w-32" />
        <div className="skeleton h-6 w-40" />
      </div>
      <div className="grid gap-2">
        <div className="skeleton h-6 w-full" />
        <div className="skeleton h-6 w-3/4" />
      </div>
      <div className="skeleton h-5 w-2/3" />
    </div>
  );
}

function Result({ result }: { result: ClockResult }) {
  const severe = isSevere(result.urgency);
  return (
    <div className="settle rule-top grid gap-4 pt-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span
          className={
            severe
              ? "button-sm rounded-md bg-pink px-2 py-1 text-on-pink"
              : "button-sm rounded-md border border-teal px-2 py-1 text-teal"
          }
        >
          {describeUrgency(result.urgency)}
        </span>
        {result.indiaDeadline && (
          <h3 className="heading-5 tabular-nums text-teal">
            <span className="sr-only">Deadline: </span>
            {formatDeadline(result.indiaDeadline)}
          </h3>
        )}
      </div>

      {result.daysRemaining !== null && (
        <dl className="body-3 flex flex-wrap gap-x-6 gap-y-1">
          <div className="flex gap-2">
            <dt>Time left</dt>
            <dd className="body-1 tabular-nums">{formatDays(result.daysRemaining)}</dd>
          </div>
          <div className="flex gap-2">
            <dt>Foreign rights</dt>
            <dd className="body-1">{result.foreignRightsAvailable ? "still possible" : "probably gone"}</dd>
          </div>
        </dl>
      )}

      <p className="body-7">{result.recommendedAction}</p>

      {result.caveats.length > 0 && (
        <ul className="caption-2 grid gap-1">
          {result.caveats.map((caveat) => (
            <li key={caveat}>{caveat}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
