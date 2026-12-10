import { parseClockResponse } from "@/lib/deadline";
import { BodyTooLarge, mediaType, readCappedText } from "@/lib/http";
import { validateClockRequest } from "@/lib/validation";

/**
 * Same-origin proxy to the backend's /clock.
 *
 * The browser never talks to FastAPI: no CORS surface, the backend URL stays
 * server-side, and input is validated here before Python sees it.
 */

const MAX_BODY_BYTES = 2048;
const BACKEND_TIMEOUT_MS = 5000;

function json(body: unknown, status: number, extra: HeadersInit = {}) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store", ...extra },
  });
}

const TRY_AGAIN =
  "We couldn't work out your deadline just now. Try again in a minute; nothing you entered was lost.";

export async function POST(request: Request) {
  if (mediaType(request) !== "application/json") {
    return json({ error: "Send the form as JSON." }, 415);
  }

  let raw: string;
  try {
    raw = await readCappedText(request, MAX_BODY_BYTES);
  } catch (error) {
    if (error instanceof BodyTooLarge) return json({ error: "That request was too large." }, 413);
    throw error;
  }

  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    return json({ error: "The form arrived garbled. Reload the page and try again." }, 400);
  }

  const validation = validateClockRequest(input);
  if (!validation.ok) {
    return json({ error: validation.message, field: validation.field }, 422);
  }

  const backend = (process.env.BACKEND_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");

  let upstream: Response;
  try {
    upstream = await fetch(`${backend}/clock`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(process.env.BACKEND_INTERNAL_TOKEN ? { "x-internal-token": process.env.BACKEND_INTERNAL_TOKEN } : {}),
      },
      body: JSON.stringify(validation.value),
      signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    console.error("clock backend unreachable", { timedOut });
    return json({ error: TRY_AGAIN }, timedOut ? 504 : 502);
  }

  if (!upstream.ok) {
    console.error("clock backend error", { status: upstream.status });
    return json({ error: TRY_AGAIN }, 502);
  }

  try {
    return json(parseClockResponse(await upstream.json()), 200);
  } catch {
    console.error("clock backend sent an unexpected body");
    return json({ error: TRY_AGAIN }, 502);
  }
}
