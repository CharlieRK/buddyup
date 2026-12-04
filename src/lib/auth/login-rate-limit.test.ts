// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LOGIN_ATTEMPT_LIMIT,
  LOGIN_IP_LIMIT,
  limitLoginAttempt,
} from "@/lib/auth/login-rate-limit";
import { resetRateLimits } from "@/lib/auth/rate-limit";

const PASSWORD = "hunter2-secret";

// Same shape Auth.js receives from the signIn() client helper.
function attempt(email: string | null, ip = "203.0.113.1", password = PASSWORD): Request {
  const body = new URLSearchParams({ password, csrfToken: "t", callbackUrl: "/explore" });
  if (email !== null) body.set("email", email);
  return new Request("http://localhost:3000/api/auth/callback/credentials", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "x-forwarded-for": ip },
    body,
  });
}

async function countBlocked(requests: Request[]): Promise<number> {
  let blocked = 0;
  for (const request of requests) {
    if ((await limitLoginAttempt(request)) !== null) blocked += 1;
  }
  return blocked;
}

beforeEach(() => resetRateLimits());
afterEach(() => vi.useRealTimers());

describe("login rate limit constants", () => {
  it("allows 5 attempts per IP and email and 20 per IP in 15 minutes (rate limit)", () => {
    expect(LOGIN_ATTEMPT_LIMIT).toEqual({ limit: 5, windowMs: 900000 });
    expect(LOGIN_IP_LIMIT).toEqual({ limit: 20, windowMs: 900000 });
  });
});

describe("limitLoginAttempt", () => {
  it("allows the first 5 attempts and blocks the 6th from the same IP and email (rate limit)", async () => {
    for (let i = 0; i < 5; i += 1) {
      expect(await limitLoginAttempt(attempt("ada@northeastern.edu"))).toBeNull();
    }
    const blocked = await limitLoginAttempt(attempt("ada@northeastern.edu"));
    expect(blocked).toBeInstanceOf(Response);
  });

  it("counts failed and correct attempts alike, so every attempt is counted (rate limit)", async () => {
    const requests = [
      ...Array.from({ length: 3 }, () => attempt("ada@northeastern.edu", "203.0.113.1", "right one")),
      ...Array.from({ length: 3 }, () => attempt("ada@northeastern.edu", "203.0.113.1", "wrong one")),
    ];
    expect(await countBlocked(requests)).toBe(1);
  });

  it("shares one bucket for the same email in different cases and with spaces (rate limit)", async () => {
    const emails = ["ADA@Northeastern.edu ", "ada@northeastern.edu", " Ada@northeastern.edu", "ada@NORTHEASTERN.edu", "ada@northeastern.edu"];
    for (const email of emails) expect(await limitLoginAttempt(attempt(email))).toBeNull();
    expect(await limitLoginAttempt(attempt("ada@northeastern.edu"))).not.toBeNull();
  });

  it("treats a missing email as one empty-string bucket (rate limit)", async () => {
    expect(await countBlocked(Array.from({ length: 6 }, () => attempt(null)))).toBe(1);
  });

  it("does not block the same email from different IPs: no global email lockout (rate limit)", async () => {
    const requests = Array.from({ length: 10 }, (_, i) => attempt("ada@northeastern.edu", `198.51.100.${i + 1}`));
    expect(await countBlocked(requests)).toBe(0);
  });

  it("does not let one IP's attempts block another IP using the same email (rate limit)", async () => {
    for (let i = 0; i < 6; i += 1) await limitLoginAttempt(attempt("ada@northeastern.edu", "203.0.113.1"));
    expect(await limitLoginAttempt(attempt("ada@northeastern.edu", "203.0.113.2"))).toBeNull();
  });

  it("blocks the 21st attempt from one IP that tries many different emails (rate limit)", async () => {
    for (let i = 0; i < 20; i += 1) {
      expect(await limitLoginAttempt(attempt(`user${i}@northeastern.edu`))).toBeNull();
    }
    expect(await limitLoginAttempt(attempt("user20@northeastern.edu"))).not.toBeNull();
  });

  it("leaves a different IP unaffected by the per-IP limit (rate limit)", async () => {
    for (let i = 0; i < 21; i += 1) await limitLoginAttempt(attempt(`user${i}@northeastern.edu`));
    expect(await limitLoginAttempt(attempt("user0@northeastern.edu", "203.0.113.50"))).toBeNull();
  });

  it("allows attempts again after the window passes (rate limit)", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
    for (let i = 0; i < 6; i += 1) await limitLoginAttempt(attempt("ada@northeastern.edu"));
    expect(await limitLoginAttempt(attempt("ada@northeastern.edu"))).not.toBeNull();
    vi.setSystemTime(new Date("2026-12-01T10:15:01Z"));
    expect(await limitLoginAttempt(attempt("ada@northeastern.edu"))).toBeNull();
  });

  it("leaves the original request body readable (rate limit)", async () => {
    const request = attempt("ada@northeastern.edu");
    await limitLoginAttempt(request);
    const form = await request.formData();
    expect(form.get("email")).toBe("ada@northeastern.edu");
    expect(form.get("password")).toBe(PASSWORD);
  });
});

describe("blocked response", () => {
  async function blockedResponse(): Promise<Response> {
    let last: Response | null = null;
    for (let i = 0; i < 6; i += 1) last = await limitLoginAttempt(attempt("ada@northeastern.edu"));
    if (!last) throw new Error("expected the 6th attempt to be blocked");
    return last;
  }

  it("is a 429 with an integer Retry-After of 1 to 900 seconds (rate limit)", async () => {
    const response = await blockedResponse();
    expect(response.status).toBe(429);
    const retryAfter = response.headers.get("Retry-After");
    expect(retryAfter).toMatch(/^\d+$/);
    expect(Number(retryAfter)).toBeGreaterThanOrEqual(1);
    expect(Number(retryAfter)).toBeLessThanOrEqual(900);
  });

  it("is JSON carrying an Auth.js error URL on the same origin with code rate_limited (rate limit)", async () => {
    const response = await blockedResponse();
    expect(response.headers.get("content-type")).toContain("application/json");
    const body = (await response.json()) as { url: string };
    const url = new URL(body.url);
    expect(url.origin).toBe("http://localhost:3000");
    expect(url.pathname).toBe("/api/auth/error");
    expect(url.searchParams.get("error")).toBe("CredentialsSignin");
    expect(url.searchParams.get("code")).toBe("rate_limited");
  });

  it("never echoes the password or email back (security)", async () => {
    const text = await (await blockedResponse()).text();
    expect(text).not.toContain("hunter2");
    expect(text.toLowerCase()).not.toContain("ada");
    expect(text).not.toContain("northeastern");
  });
});
