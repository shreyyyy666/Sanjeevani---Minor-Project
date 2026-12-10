import { NextResponse, type NextRequest } from "next/server";

import { createRateLimiter } from "@/lib/rate-limit";

/**
 * Rate limits on the API, applied before any route handler runs.
 *
 * Per-instance memory (see lib/rate-limit.ts). The client key comes from
 * the right of X-Forwarded-For, never the left: Next.js appends the socket
 * address last, and anything to its left was written by the client
 * (security review M1). Behind N trusted proxies, set TRUSTED_PROXY_HOPS=N.
 */
const LIMITS = {
  "/api/clock": createRateLimiter({ limit: 30, windowMs: 60_000 }),
  "/api/pilot": createRateLimiter({ limit: 5, windowMs: 60_000 }),
  // Analysis is the product, so the budget is generous; route search is the
  // expensive one, since each call runs a tree search on a worker.
  "/api/analysis/detect": createRateLimiter({ limit: 40, windowMs: 60_000 }),
  "/api/analysis/profile": createRateLimiter({ limit: 120, windowMs: 60_000 }),
  "/api/analysis/routes": createRateLimiter({ limit: 10, windowMs: 60_000 }),
} as const;
const FALLBACK = createRateLimiter({ limit: 60, windowMs: 60_000 });

export function clientKey(request: NextRequest): string {
  const hops = Math.max(0, Number(process.env.TRUSTED_PROXY_HOPS ?? 0) || 0);
  const chain = (request.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  // Rightmost entry is the socket; each trusted hop vouches for one more to its left.
  const index = chain.length - 1 - hops;
  return (index >= 0 ? chain[index] : chain[0]) || "unknown";
}

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const limiter = LIMITS[path as keyof typeof LIMITS] ?? FALLBACK;
  const decision = limiter.check(`${path}|${clientKey(request)}`);

  if (!decision.allowed) {
    return NextResponse.json(
      { error: "That's a lot of requests in a short time. Wait a minute and try again." },
      {
        status: 429,
        headers: {
          "retry-after": String(decision.retryAfterSeconds),
          "cache-control": "no-store",
        },
      },
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
