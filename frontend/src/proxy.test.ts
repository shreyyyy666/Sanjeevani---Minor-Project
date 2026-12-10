// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { clientKey, config, proxy } from "@/proxy";

/** The second hop stands for the socket address Next appends. */
function req(path: string, ip: string, method = "POST", socket = "10.0.0.1") {
  return new NextRequest(`http://localhost${path}`, {
    method,
    headers: { "x-forwarded-for": `${ip}, ${socket}` },
  });
}

describe("proxy rate limiting", () => {
  it("only runs on API routes", () => {
    expect(config.matcher).toEqual(["/api/:path*"]);
  });

  it("ignores client-supplied forwarded addresses and keys on the hop Next appends (M1)", () => {
    // req() sends "203.0.113.9, 10.0.0.1": the first value is attacker controlled.
    expect(clientKey(req("/api/clock", "203.0.113.9"))).toBe("10.0.0.1");
  });

  it("trusts exactly the configured number of proxy hops", () => {
    process.env.TRUSTED_PROXY_HOPS = "1";
    try {
      expect(clientKey(req("/api/clock", "203.0.113.9"))).toBe("203.0.113.9");
    } finally {
      delete process.env.TRUSTED_PROXY_HOPS;
    }
  });

  it("can't be bypassed by rotating a spoofed X-Forwarded-For", () => {
    const statuses = Array.from({ length: 6 }, (_, i) =>
      proxy(
        new NextRequest("http://localhost/api/pilot", {
          method: "POST",
          headers: { "x-forwarded-for": `198.18.0.${i}, 192.0.2.77` },
        }),
      ).status,
    );
    expect(statuses[5]).toBe(429);
  });

  it("lets normal use through", () => {
    const response = proxy(req("/api/clock", "x", "POST", "198.51.100.1"));
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("returns 429 with Retry-After once a client exceeds the clock limit", () => {
    let last: Response | undefined;
    for (let i = 0; i < 31; i++) last = proxy(req("/api/clock", "x", "POST", "198.51.100.2"));
    expect(last!.status).toBe(429);
    expect(Number(last!.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("limits the pilot form much more tightly", () => {
    const results = Array.from({ length: 6 }, () => proxy(req("/api/pilot", "x", "POST", "198.51.100.3")).status);
    expect(results.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(results[5]).toBe(429);
  });

  it("keeps separate budgets per client", () => {
    for (let i = 0; i < 31; i++) proxy(req("/api/clock", "x", "POST", "198.51.100.4"));
    expect(proxy(req("/api/clock", "x", "POST", "198.51.100.5")).status).toBe(200);
  });
});
