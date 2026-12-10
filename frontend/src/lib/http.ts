/**
 * Request helpers for route handlers.
 */

export class BodyTooLarge extends Error {}

/**
 * Read a request body as text, aborting as soon as it passes `maxBytes`.
 * Never buffers more than the cap, even for chunked bodies with no
 * Content-Length (security review M2).
 */
export async function readCappedText(request: Request, maxBytes: number): Promise<string> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new BodyTooLarge();
  if (!request.body) return "";

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new BodyTooLarge();
    }
    chunks.push(value);
  }

  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(joined);
}

/** The media type alone, lowercased, without parameters such as charset. */
export function mediaType(request: Request): string {
  return (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
}

/**
 * True when the request has no Origin (same-origin form posts from older
 * browsers, or server-side callers) or its Origin matches the host the
 * browser addressed. That's the Host header, not request.url, which a
 * framework may rewrite to its own idea of the server name.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const allowed = new Set<string>([new URL(request.url).host]);
  for (const header of ["host", "x-forwarded-host"]) {
    const value = request.headers.get(header);
    if (value) allowed.add(value.split(",")[0].trim());
  }
  return allowed.has(originHost);
}
