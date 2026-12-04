// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/auth/rate-limit";

const handlers = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }));

vi.mock("@/auth", () => ({ handlers }));

import { GET, POST } from "@/app/api/auth/[...nextauth]/route";

// This route is public and handled by Auth.js (sign-in has no session yet), so the usual
// "returns 401 when not signed in" case does not apply. This is a documented exception.

function credentialsAttempt(email: string, ip = "203.0.113.1"): Request {
  return new Request("http://localhost/api/auth/callback/credentials", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "x-forwarded-for": ip },
    body: new URLSearchParams({ email, password: "pw", csrfToken: "t", callbackUrl: "/explore" }),
  });
}

beforeEach(() => {
  resetRateLimits();
  handlers.GET.mockReset();
  handlers.POST.mockReset();
  handlers.GET.mockImplementation(async () => new Response("get-ok"));
  handlers.POST.mockImplementation(async () => new Response("post-ok"));
});

describe("/api/auth/[...nextauth]", () => {
  it("delegates GET to Auth.js (US-02 AC1)", async () => {
    const request = new Request("http://localhost/api/auth/session");
    const response = await GET(request);
    expect(handlers.GET).toHaveBeenCalledTimes(1);
    expect(await response.text()).toBe("get-ok");
  });

  it("delegates the first 5 credential attempts to Auth.js (US-02 AC1)", async () => {
    for (let i = 0; i < 5; i += 1) {
      const response = await POST(credentialsAttempt("ada@northeastern.edu"));
      expect(await response.text()).toBe("post-ok");
    }
    expect(handlers.POST).toHaveBeenCalledTimes(5);
  });

  it("blocks the 6th credential attempt with 429 and Retry-After without calling Auth.js (rate limit)", async () => {
    for (let i = 0; i < 5; i += 1) await POST(credentialsAttempt("ada@northeastern.edu"));
    const response = await POST(credentialsAttempt("ada@northeastern.edu"));
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(handlers.POST).toHaveBeenCalledTimes(5);
  });

  it("never rate limits sign-out, so a user can always log out (US-02 AC3)", async () => {
    for (let i = 0; i < 30; i += 1) {
      const response = await POST(
        new Request("http://localhost/api/auth/signout", {
          method: "POST",
          headers: { "x-forwarded-for": "203.0.113.1", "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ csrfToken: "t" }),
        }),
      );
      expect(response.status).toBe(200);
    }
    expect(handlers.POST).toHaveBeenCalledTimes(30);
  });
});
