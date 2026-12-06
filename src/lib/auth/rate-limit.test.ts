// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkRateLimit,
  getClientIp,
  rateLimitEntryCount,
  resetRateLimits,
} from "@/lib/auth/rate-limit";

const options = { limit: 3, windowMs: 60_000 };

describe("checkRateLimit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetRateLimits();
  });
  afterEach(() => vi.useRealTimers());

  it("allows the first `limit` calls in a window (rate limit)", () => {
    for (let i = 0; i < 3; i++) expect(checkRateLimit("ip-a", options).allowed).toBe(true);
  });

  it("blocks the call after the limit with a retry-after (rate limit)", () => {
    for (let i = 0; i < 3; i++) checkRateLimit("ip-a", options);
    const result = checkRateLimit("ip-a", options);
    expect(result.allowed).toBe(false);
    expect(result.retryAfterSeconds).toBeGreaterThan(0);
    expect(result.retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it("resets after the window passes (rate limit)", () => {
    for (let i = 0; i < 4; i++) checkRateLimit("ip-a", options);
    vi.advanceTimersByTime(60_001);
    expect(checkRateLimit("ip-a", options).allowed).toBe(true);
  });

  it("keeps keys independent (rate limit)", () => {
    for (let i = 0; i < 4; i++) checkRateLimit("ip-a", options);
    expect(checkRateLimit("ip-b", options).allowed).toBe(true);
  });

  it("resetRateLimits clears all state (rate limit)", () => {
    for (let i = 0; i < 4; i++) checkRateLimit("ip-a", options);
    resetRateLimits();
    expect(checkRateLimit("ip-a", options).allowed).toBe(true);
    expect(rateLimitEntryCount()).toBe(1);
  });

  it("removes expired entries so the map does not grow forever (rate limit)", () => {
    checkRateLimit("ip-a", options);
    checkRateLimit("ip-b", options);
    expect(rateLimitEntryCount()).toBe(2);
    vi.advanceTimersByTime(60_001);
    checkRateLimit("ip-c", options);
    expect(rateLimitEntryCount()).toBe(1);
  });
});

describe("getClientIp", () => {
  it("uses the first x-forwarded-for value, trimmed (rate limit)", () => {
    const request = new Request("http://localhost/x", {
      headers: { "x-forwarded-for": "  203.0.113.5 , 10.0.0.1" },
    });
    expect(getClientIp(request)).toBe("203.0.113.5");
  });

  it("returns unknown when the header is missing (rate limit)", () => {
    expect(getClientIp(new Request("http://localhost/x"))).toBe("unknown");
  });

  it("returns unknown when the header is empty (rate limit)", () => {
    const request = new Request("http://localhost/x", { headers: { "x-forwarded-for": "" } });
    expect(getClientIp(request)).toBe("unknown");
  });
});
