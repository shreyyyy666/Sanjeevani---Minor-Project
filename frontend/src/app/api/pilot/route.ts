import { BodyTooLarge, isSameOrigin, mediaType, readCappedText } from "@/lib/http";
import { validatePilotRequest } from "@/lib/validation";

/**
 * Pilot sign-up. Works as a plain HTML form post, so it needs no JavaScript.
 *
 * Where it sends data: PILOT_WEBHOOK_URL (a CRM or email hook). In
 * development with no webhook, requests are accepted and dropped. In
 * production with no webhook they are refused, because accepting a request
 * with nowhere to send it would lose it silently.
 */

const MAX_BODY_BYTES = 8192;

/**
 * A relative 303 redirect. Built from the path alone, never request.url,
 * which the framework may have rewritten to a different host name.
 */
function redirect(_request: Request, path: string, params?: Record<string, string>) {
  const query = new URLSearchParams(params ?? {}).toString();
  return new Response(null, { status: 303, headers: { location: query ? `${path}?${query}` : path } });
}

export async function POST(request: Request) {
  // Cross-site posts are refused, so other sites can't submit on a visitor's behalf (L2).
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Requests must come from this site." }, { status: 403 });
  }
  if (mediaType(request) !== "application/x-www-form-urlencoded") {
    return Response.json({ error: "Send the form as a normal form post." }, { status: 415 });
  }

  let raw: string;
  try {
    raw = await readCappedText(request, MAX_BODY_BYTES);
  } catch (error) {
    if (error instanceof BodyTooLarge) return redirect(request, "/pilot", { error: "too_long" });
    throw error;
  }

  const fields = Object.fromEntries(new URLSearchParams(raw));
  const result = validatePilotRequest(fields);

  if (!result.ok) {
    // Bots get the same success page as people, so they learn nothing.
    if (result.spam) return redirect(request, "/thank-you");
    // Only the field name goes in the URL, never what was typed.
    return redirect(request, "/pilot", { error: result.field });
  }

  const webhook = process.env.PILOT_WEBHOOK_URL;
  if (!webhook) {
    if (process.env.NODE_ENV === "production") {
      console.error("pilot request refused: PILOT_WEBHOOK_URL is not set");
      return redirect(request, "/pilot", { error: "delivery" });
    }
    return redirect(request, "/thank-you");
  }

  try {
    const response = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...result.value, receivedAt: new Date().toISOString() }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`webhook responded ${response.status}`);
  } catch (error) {
    // Log the failure, never the person's details.
    console.error("pilot request delivery failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return redirect(request, "/pilot", { error: "delivery" });
  }

  return redirect(request, "/thank-you");
}
