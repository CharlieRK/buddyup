// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/auth/rate-limit";

const handlers = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }));

vi.mock("@/auth", () => ({ handlers }));

import { POST } from "@/app/api/auth/[...nextauth]/route";

// Security review of #5: the throttle used `pathname.endsWith("/callback/credentials")`, so path
// spellings that Next or Auth.js may still route to the credentials action could skip the count
// (trailing slashes, repeated slashes, percent-encoding, upper case). Every spelling of a
// credentials sign-in must share the same throttle; undecodable paths fail closed (counted).
// This route is public and handled by Auth.js, so no 401 case applies here.

function attempt(path: string, ip = "203.0.113.1"): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "x-forwarded-for": ip },
    body: new URLSearchParams({ email: "ada@northeastern.edu", password: "pw", csrfToken: "t" }),
  });
}

beforeEach(() => {
  resetRateLimits();
  handlers.GET.mockReset();
  handlers.POST.mockReset();
  handlers.POST.mockImplementation(async () => new Response("post-ok"));
});

describe("credentials sign-in path variants share one rate limit (rate limit)", () => {
  it.each([
    ["the canonical path", "/api/auth/callback/credentials"],
    ["a trailing slash", "/api/auth/callback/credentials/"],
    ["several trailing slashes", "/api/auth/callback/credentials//"],
    ["repeated slashes inside", "/api/auth//callback//credentials"],
    ["an upper-case provider id", "/api/auth/callback/CREDENTIALS"],
    ["an upper-case action", "/api/auth/CALLBACK/credentials"],
    ["a percent-encoded provider id", "/api/auth/callback/%63redentials"],
    ["a percent-encoded action", "/api/auth/%63allback/credentials"],
    ["a double-encoded provider id", "/api/auth/callback/%2563redentials"],
    ["an encoded slash", "/api/auth/callback%2Fcredentials"],
    ["the signin action", "/api/auth/signin/credentials"],
    ["an undecodable path (fail closed)", "/api/auth/callback/%E0%A4%A"],
  ])("blocks the 6th attempt through %s with 429 and Retry-After", async (_name, path) => {
    for (let i = 0; i < 5; i += 1) {
      expect((await POST(attempt(path))).status).toBe(200);
    }
    const blocked = await POST(attempt(path));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(handlers.POST).toHaveBeenCalledTimes(5);
  });

  it("counts different spellings in one shared bucket, so mixing them does not add attempts", async () => {
    const spellings = [
      "/api/auth/callback/credentials",
      "/api/auth/callback/credentials/",
      "/api/auth/callback/%63redentials",
      "/api/auth/callback/CREDENTIALS",
      "/api/auth//callback/credentials",
    ];
    for (const path of spellings) expect((await POST(attempt(path))).status).toBe(200);
    expect((await POST(attempt("/api/auth/callback/credentials"))).status).toBe(429);
    expect(handlers.POST).toHaveBeenCalledTimes(5);
  });

  it.each(["/api/auth/signout", "/api/auth/session", "/api/auth/csrf", "/api/auth/providers"])(
    "never rate limits %s (US-02 AC3)",
    async (path) => {
      for (let i = 0; i < 30; i += 1) expect((await POST(attempt(path))).status).toBe(200);
      expect(handlers.POST).toHaveBeenCalledTimes(30);
    },
  );
});
