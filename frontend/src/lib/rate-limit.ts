/**
 * Fixed-window rate limiter, in memory.
 *
 * Per-instance only: with several server instances each keeps its own
 * counts, so the effective limit is `limit × instances`. Good enough to stop
 * a single client hammering one instance; replace with a shared store (Redis)
 * before scaling out. Recorded in docs/memory.md.
 */
export interface RateLimiterOptions {
  limit: number;
  windowMs: number;
  /** Cap on tracked keys, so a flood of spoofed IPs can't exhaust memory. */
  maxKeys?: number;
}

export interface RateDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter({ limit, windowMs, maxKeys = 10_000 }: RateLimiterOptions) {
  // Map keeps insertion order, so the first key is the oldest.
  const buckets = new Map<string, Bucket>();

  function check(key: string, now: number = Date.now()): RateDecision {
    let bucket = buckets.get(key);

    if (!bucket || now >= bucket.resetAt) {
      buckets.delete(key);
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
      while (buckets.size > maxKeys) {
        const oldest = buckets.keys().next().value;
        if (oldest === undefined) break;
        buckets.delete(oldest);
      }
    }

    if (bucket.count >= limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      };
    }

    bucket.count += 1;
    return { allowed: true, remaining: limit - bucket.count, retryAfterSeconds: 0 };
  }

  return { check, size: () => buckets.size };
}
