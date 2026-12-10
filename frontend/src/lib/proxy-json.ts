/**
 * Shared JSON proxy for the analysis endpoints.
 *
 * Same rules as the deadline proxy: the browser never addresses FastAPI, the
 * body is capped while it is read, and a backend failure becomes a message
 * someone can act on rather than a stack trace.
 */

import { BodyTooLarge, mediaType, readCappedText } from "@/lib/http";

export interface ProxyOptions {
  /** Path on the backend, e.g. "/analysis/detect". */
  path: string;
  maxBytes: number;
  timeoutMs: number;
  /** What to tell the user when the backend fails. */
  failureMessage: string;
}

function json(body: unknown, status: number) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function proxyJson(request: Request, options: ProxyOptions): Promise<Response> {
  if (mediaType(request) !== "application/json") {
    return json({ error: "Send this as JSON." }, 415);
  }

  let raw: string;
  try {
    raw = await readCappedText(request, options.maxBytes);
  } catch (error) {
    if (error instanceof BodyTooLarge) {
      const mb = Math.round(options.maxBytes / 1024 / 1024);
      return json({ error: `That is larger than the ${mb} MB this accepts. Send a shorter piece.` }, 413);
    }
    throw error;
  }

  try {
    JSON.parse(raw);
  } catch {
    return json({ error: "The request arrived garbled. Reload the page and try again." }, 400);
  }

  const backend = (process.env.BACKEND_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
  let upstream: Response;
  try {
    upstream = await fetch(`${backend}${options.path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(process.env.BACKEND_INTERNAL_TOKEN
          ? { "x-internal-token": process.env.BACKEND_INTERNAL_TOKEN }
          : {}),
      },
      body: raw,
      signal: AbortSignal.timeout(options.timeoutMs),
      cache: "no-store",
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    console.error("analysis backend unreachable", { path: options.path, timedOut });
    return json({ error: options.failureMessage }, timedOut ? 504 : 502);
  }

  let body: unknown;
  try {
    body = await upstream.json();
  } catch {
    console.error("analysis backend sent an unexpected body", { path: options.path });
    return json({ error: options.failureMessage }, 502);
  }

  if (!upstream.ok) {
    // The backend's 4xx messages are written for the researcher, so they are
    // passed through; 5xx details are not.
    const detail =
      upstream.status < 500 && typeof (body as { detail?: unknown })?.detail === "string"
        ? ((body as { detail: string }).detail satisfies string)
        : options.failureMessage;
    console.error("analysis backend error", { path: options.path, status: upstream.status });
    return json({ error: detail }, upstream.status < 500 ? upstream.status : 502);
  }

  return json(body, 200);
}
