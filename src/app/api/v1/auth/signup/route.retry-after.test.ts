// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { UserStore } from "@/lib/auth/user-store";
import { POST } from "@/app/api/v1/auth/signup/route";

const findByEmail = vi.fn<UserStore["findByEmail"]>();
const create = vi.fn<UserStore["create"]>();
const store: UserStore = { findByEmail, create };

vi.mock("@/lib/auth/user-store", () => ({ getUserStore: () => store }));

function signup(ip: string) {
  return POST(
    new Request("http://localhost/api/v1/auth/signup", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({ name: "Ada", email: "ada@northeastern.edu", password: "correct horse" }),
    }),
  );
}

beforeEach(() => {
  resetRateLimits();
  findByEmail.mockReset();
  create.mockReset();
  findByEmail.mockResolvedValue(null);
  create.mockImplementation(async (data) => ({ id: "u1", name: data.name, email: data.email }));
});

describe("POST /api/v1/auth/signup rate limit headers", () => {
  it("sends a Retry-After of 1 to 900 seconds on 429 and keeps RATE_LIMITED (rate limit)", async () => {
    for (let i = 0; i < 5; i += 1) await signup("203.0.113.9");
    const blocked = await signup("203.0.113.9");
    expect(blocked.status).toBe(429);
    const retryAfter = blocked.headers.get("Retry-After");
    expect(retryAfter).toMatch(/^\d+$/);
    expect(Number(retryAfter)).toBeGreaterThanOrEqual(1);
    expect(Number(retryAfter)).toBeLessThanOrEqual(900);
    const body = (await blocked.json()) as { error: { code: string } };
    expect(body.error.code).toBe("RATE_LIMITED");
  });
});
