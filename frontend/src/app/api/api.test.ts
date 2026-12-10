// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as clockPost } from "@/app/api/clock/route";
import { POST as pilotPost } from "@/app/api/pilot/route";
import { createRateLimiter } from "@/lib/rate-limit";
import { validateClockRequest, validatePilotRequest } from "@/lib/validation";

const BACKEND_OK = {
  urgency: "act_now",
  india_deadline: "2026-06-20",
  days_remaining: 19,
  foreign_rights_available: true,
  recommended_action: "File a provisional application before that date.",
  caveats: ["Not legal advice."],
};

function jsonRequest(body: unknown, init: RequestInit = {}) {
  return new Request("http://localhost/api/clock", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
    ...init,
  });
}

function formRequest(fields: Record<string, string>) {
  return new Request("http://localhost/api/pilot", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  });
}

const VALID_PILOT = {
  name: "Dr. A. Rao",
  email: "a.rao@university.ac.in",
  institution: "Example Institute of Science",
  role: "tech_transfer",
  message: "",
  website: "",
};

describe("validateClockRequest", () => {
  it("accepts a minimal valid request", () => {
    expect(validateClockRequest({ disclosure: "not_yet_disclosed" })).toEqual({
      ok: true,
      value: { disclosure: "not_yet_disclosed" },
    });
  });

  it("accepts ISO dates", () => {
    const result = validateClockRequest({
      disclosure: "journal_article",
      disclosure_date: "2026-06-20",
    });
    expect(result.ok).toBe(true);
  });

  it("rejects an unknown disclosure kind", () => {
    const result = validateClockRequest({ disclosure: "tweet" });
    expect(result).toMatchObject({ ok: false, field: "disclosure" });
  });

  it("rejects malformed and impossible dates", () => {
    expect(validateClockRequest({ disclosure: "preprint", disclosure_date: "20/06/2026" }).ok).toBe(false);
    expect(validateClockRequest({ disclosure: "preprint", disclosure_date: "2026-02-31" }).ok).toBe(false);
  });

  it("ignores unexpected fields instead of forwarding them", () => {
    const result = validateClockRequest({ disclosure: "preprint", admin: true });
    expect(result.ok && "admin" in result.value).toBe(false);
  });
});

describe("security review fixes", () => {
  it("L3: bounds the year to a sensible range", () => {
    expect(validateClockRequest({ disclosure: "preprint", disclosure_date: "0000-01-01" }).ok).toBe(false);
    expect(validateClockRequest({ disclosure: "preprint", disclosure_date: "9999-12-31" }).ok).toBe(false);
    expect(validateClockRequest({ disclosure: "preprint", disclosure_date: "2026-06-20" }).ok).toBe(true);
  });

  it("I3: matches the JSON media type exactly", async () => {
    const response = await clockPost(
      new Request("http://localhost/api/clock", {
        method: "POST",
        headers: { "content-type": "application/json-evil" },
        body: JSON.stringify({ disclosure: "preprint" }),
      }),
    );
    expect(response.status).toBe(415);
  });

  it("M2: stops reading a chunked body as soon as it passes the cap", async () => {
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        if (pulled > 10_000) controller.close();
        else controller.enqueue(new Uint8Array(1024).fill(32));
      },
    });
    const response = await clockPost(
      new Request("http://localhost/api/clock", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: stream,
        // @ts-expect-error duplex is required for streamed bodies in Node
        duplex: "half",
      }),
    );
    expect(response.status).toBe(413);
    // 2 KB cap: it must stop after a handful of 1 KB chunks, not read all 10 MB.
    expect(pulled).toBeLessThan(10);
  });

  it("sends the internal token to the backend when configured", async () => {
    vi.stubEnv("BACKEND_URL", "http://backend.test");
    vi.stubEnv("BACKEND_INTERNAL_TOKEN", "s3cret-token");
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(BACKEND_OK), { status: 200 }));
    await clockPost(jsonRequest({ disclosure: "preprint" }));
    const headers = fetchMock.mock.calls[0][1]!.headers as Record<string, string>;
    expect(headers["x-internal-token"]).toBe("s3cret-token");
    vi.unstubAllEnvs();
  });

  it("L2: refuses pilot posts from another origin", async () => {
    const request = new Request("http://localhost/api/pilot", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", origin: "https://evil.example" },
      body: new URLSearchParams(VALID_PILOT).toString(),
    });
    expect((await pilotPost(request)).status).toBe(403);
  });

  it("L2: refuses pilot posts that aren't form encoded", async () => {
    const request = new Request("http://localhost/api/pilot", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: new URLSearchParams(VALID_PILOT).toString(),
    });
    expect((await pilotPost(request)).status).toBe(415);
  });

  it("L2: compares Origin with the Host the browser used, not the server's own URL", async () => {
    const request = new Request("http://localhost:3100/api/pilot", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin: "http://127.0.0.1:3100",
        host: "127.0.0.1:3100",
      },
      body: new URLSearchParams(VALID_PILOT).toString(),
    });
    expect((await pilotPost(request)).status).toBe(303);
  });

  it("L2: accepts same-origin pilot posts", async () => {
    const request = new Request("http://localhost/api/pilot", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", origin: "http://localhost" },
      body: new URLSearchParams(VALID_PILOT).toString(),
    });
    expect((await pilotPost(request)).status).toBe(303);
  });
});

describe("validatePilotRequest", () => {
  it("accepts a valid request", () => {
    expect(validatePilotRequest(VALID_PILOT).ok).toBe(true);
  });

  it("requires a work email", () => {
    expect(validatePilotRequest({ ...VALID_PILOT, email: "nope" })).toMatchObject({
      ok: false,
      field: "email",
    });
  });

  it("caps field lengths", () => {
    expect(validatePilotRequest({ ...VALID_PILOT, name: "x".repeat(201) }).ok).toBe(false);
    expect(validatePilotRequest({ ...VALID_PILOT, message: "x".repeat(2001) }).ok).toBe(false);
  });

  it("flags the honeypot as spam without telling the bot", () => {
    expect(validatePilotRequest({ ...VALID_PILOT, website: "http://spam" })).toMatchObject({
      ok: false,
      spam: true,
    });
  });
});

describe("createRateLimiter", () => {
  it("allows up to the limit, then blocks", () => {
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000 });
    expect([1, 2, 3].map(() => limiter.check("ip", 0).allowed)).toEqual([true, true, true]);
    expect(limiter.check("ip", 10).allowed).toBe(false);
  });

  it("refills after the window", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(limiter.check("ip", 0).allowed).toBe(true);
    expect(limiter.check("ip", 500).allowed).toBe(false);
    expect(limiter.check("ip", 1001).allowed).toBe(true);
  });

  it("tracks keys separately", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(limiter.check("a", 0).allowed).toBe(true);
    expect(limiter.check("b", 0).allowed).toBe(true);
  });

  it("reports when to retry", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
    limiter.check("ip", 0);
    expect(limiter.check("ip", 400).retryAfterSeconds).toBe(1);
  });

  it("bounds memory by evicting the oldest keys", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, maxKeys: 2 });
    limiter.check("a", 0);
    limiter.check("b", 0);
    limiter.check("c", 0);
    expect(limiter.size()).toBeLessThanOrEqual(2);
  });
});

describe("POST /api/clock", () => {
  beforeEach(() => {
    vi.stubEnv("BACKEND_URL", "http://backend.test");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("forwards a valid request and returns a camelCase result", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(BACKEND_OK), { status: 200 }));

    const response = await clockPost(jsonRequest({ disclosure: "journal_article", disclosure_date: "2026-06-20" }));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ urgency: "act_now", daysRemaining: 19, foreignRightsAvailable: true });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://backend.test/clock",
      expect.objectContaining({ method: "POST" }),
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("rejects invalid input with 422 and never calls the backend", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const response = await clockPost(jsonRequest({ disclosure: "tweet" }));
    expect(response.status).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();
    const body = await response.json();
    expect(body.error).toMatch(/choose what has been published/i);
  });

  it("rejects malformed JSON with 400", async () => {
    const response = await clockPost(jsonRequest("{not json"));
    expect(response.status).toBe(400);
  });

  it("rejects oversized bodies with 413", async () => {
    const response = await clockPost(
      jsonRequest({ disclosure: "preprint", padding: "x".repeat(5000) }),
    );
    expect(response.status).toBe(413);
  });

  it("rejects non-JSON content types with 415", async () => {
    const response = await clockPost(
      new Request("http://localhost/api/clock", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: "disclosure=preprint",
      }),
    );
    expect(response.status).toBe(415);
  });

  it("returns 502 with a recoverable message when the backend fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("boom", { status: 500 }));
    const response = await clockPost(jsonRequest({ disclosure: "preprint" }));
    expect(response.status).toBe(502);
    const body = await response.json();
    // Never blames the user; always says what to do next.
    expect(body.error).toMatch(/try again/i);
    expect(body.error).not.toMatch(/500|stack|traceback/i);
  });

  it("returns 504 when the backend times out", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      Object.assign(new Error("timed out"), { name: "TimeoutError" }),
    );
    const response = await clockPost(jsonRequest({ disclosure: "preprint" }));
    expect(response.status).toBe(504);
  });

  it("returns 502 when the backend sends a malformed body", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ urgency: "unknown" }), { status: 200 }),
    );
    const response = await clockPost(jsonRequest({ disclosure: "preprint" }));
    expect(response.status).toBe(502);
  });
});

describe("POST /api/pilot", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("redirects with a relative Location, so the user stays on the host they used", async () => {
    const response = await pilotPost(formRequest(VALID_PILOT));
    expect(response.headers.get("location")).toBe("/thank-you");
  });

  it("redirects a valid request to the thank-you page with 303", async () => {
    const response = await pilotPost(formRequest(VALID_PILOT));
    expect(response.status).toBe(303);
    expect(new URL(response.headers.get("location")!, "http://base.test").pathname).toBe("/thank-you");
  });

  it("redirects an invalid request back to the form with the field in error", async () => {
    const response = await pilotPost(formRequest({ ...VALID_PILOT, email: "nope" }));
    expect(response.status).toBe(303);
    const location = new URL(response.headers.get("location")!, "http://base.test");
    expect(location.pathname).toBe("/pilot");
    expect(location.searchParams.get("error")).toBe("email");
    // Personal data must never be echoed into the URL.
    expect(location.search).not.toContain("rao");
  });

  it("sends spam to the thank-you page so bots learn nothing", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const response = await pilotPost(formRequest({ ...VALID_PILOT, website: "spam" }));
    expect(new URL(response.headers.get("location")!, "http://base.test").pathname).toBe("/thank-you");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards to the configured webhook when set", async () => {
    vi.stubEnv("PILOT_WEBHOOK_URL", "https://hooks.test/pilot");
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 204 }));
    await pilotPost(formRequest(VALID_PILOT));
    expect(fetchMock).toHaveBeenCalledWith(
      "https://hooks.test/pilot",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("sends the user back to retry if delivery fails, rather than pretending it arrived", async () => {
    vi.stubEnv("PILOT_WEBHOOK_URL", "https://hooks.test/pilot");
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("down"));
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await pilotPost(formRequest(VALID_PILOT));
    expect(response.status).toBe(303);
    const location = new URL(response.headers.get("location")!, "http://base.test");
    expect(location.pathname).toBe("/pilot");
    expect(location.searchParams.get("error")).toBe("delivery");
    expect(errorLog).toHaveBeenCalled();
    // The log line must not contain the person's details.
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("a.rao@");
  });

  it("rejects a request when no destination is configured in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await pilotPost(formRequest(VALID_PILOT));
    const location = new URL(response.headers.get("location")!, "http://base.test");
    // Accepting a lead with nowhere to send it would silently lose it.
    expect(location.searchParams.get("error")).toBe("delivery");
  });
});
