// In-memory fixed-window rate limiter.
//
// Limitations (acceptable for the demo, see docs/security.md once #19 lands):
// - State lives in one server instance. On serverless hosting (Vercel) every instance has its
//   own counters, so the real limit is higher than configured and resets on cold starts.
// - getClientIp trusts the first x-forwarded-for value. That is only safe behind a proxy that
//   overwrites the header (Vercel does); a client that reaches the server directly can spoof it.
// A shared store (Redis, Upstash) would fix both.

type Entry = { count: number; resetAt: number };

const entries = new Map<string, Entry>();

export type RateLimitOptions = { limit: number; windowMs: number };
export type RateLimitResult = { allowed: boolean; retryAfterSeconds: number };

// Every call drops expired entries first, so the map only holds keys seen in the current window.
function sweepExpired(now: number): void {
  for (const [key, entry] of entries) {
    if (entry.resetAt <= now) entries.delete(key);
  }
}

export function checkRateLimit(key: string, { limit, windowMs }: RateLimitOptions): RateLimitResult {
  const now = Date.now();
  sweepExpired(now);

  const entry = entries.get(key);
  if (!entry) {
    entries.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count < limit) {
    entry.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  }
  return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
}

export function getClientIp(request: Request): string {
  const first = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return first ? first : "unknown";
}

export function resetRateLimits(): void {
  entries.clear();
}

export function rateLimitEntryCount(): number {
  return entries.size;
}
