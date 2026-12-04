// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { UserStore } from "@/lib/auth/user-store";
import { POST } from "@/app/api/v1/auth/signup/route";

const findByEmail = vi.fn<UserStore["findByEmail"]>();
const create = vi.fn<UserStore["create"]>();
const store: UserStore = { findByEmail, create };

vi.mock("@/lib/auth/user-store", () => ({ getUserStore: () => store }));

const body = { name: "Ada Lovelace", email: "ada@northeastern.edu", password: "correct horse" };

function signup(payload: unknown, ip = "203.0.113.1", raw?: string) {
  return POST(
    new Request("http://localhost/api/v1/auth/signup", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: raw ?? JSON.stringify(payload),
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

describe("POST /api/v1/auth/signup", () => {
  // Sign-up is public by definition: the caller has no session yet, so the usual
  // "returns 401 when not signed in" case does not apply. This test documents the exception.
  it("is public: works without a session (documented exception to the 401 rule)", async () => {
    const response = await signup(body);
    expect(response.status).not.toBe(401);
    expect(response.status).toBe(201);
  });

  it("creates an account from name, email and password (US-01 AC1)", async () => {
    const response = await signup(body);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      data: { id: "u1", name: "Ada Lovelace", email: "ada@northeastern.edu" },
    });
  });

  it("rejects a non-northeastern email with a clear error (US-01 AC2)", async () => {
    const response = await signup({ ...body, email: "ada@gmail.com" });
    const json = await response.json();
    expect(response.status).toBe(400);
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(json.error.fields.email[0]).toBe("Use your @northeastern.edu email address.");
    expect(create).not.toHaveBeenCalled();
  });

  it("rejects a password shorter than 8 characters (US-01 AC3)", async () => {
    const response = await signup({ ...body, password: "short" });
    const json = await response.json();
    expect(response.status).toBe(400);
    expect(json.error.fields.password[0]).toBe("Use at least 8 characters.");
  });

  it("stores a bcrypt hash and never the plain password (US-01 AC3)", async () => {
    await signup(body);
    const stored = create.mock.calls[0]?.[0];
    expect(stored?.passwordHash).not.toBe(body.password);
    expect(stored?.passwordHash.startsWith("$2")).toBe(true);
  });

  it("never returns passwordHash or the password in the body (US-01 AC3)", async () => {
    create.mockResolvedValue({
      id: "u1",
      name: body.name,
      email: body.email,
      passwordHash: "leak",
    } as Awaited<ReturnType<UserStore["create"]>>);
    const text = await (await signup(body)).text();
    expect(text).not.toContain("passwordHash");
    expect(text).not.toContain("leak");
    expect(text).not.toContain(body.password);
  });

  it("rejects a duplicate email with a clear error (US-01 AC4)", async () => {
    findByEmail.mockResolvedValue({
      id: "u0",
      name: "Other",
      email: body.email,
      role: "USER",
      status: "ACTIVE",
      passwordHash: "$2a$10$x",
    });
    const response = await signup(body);
    const json = await response.json();
    expect(response.status).toBe(409);
    expect(json.error.code).toBe("EMAIL_TAKEN");
    expect(json.error.fields.email).toEqual(["An account with this email already exists."]);
  });

  it("returns 400 VALIDATION_ERROR for malformed JSON (security)", async () => {
    const response = await signup(undefined, "203.0.113.1", "{not json");
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 500 without leaking the original error text (security)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    findByEmail.mockRejectedValue(new Error("postgres://secret@host exploded"));
    const response = await signup(body);
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.code).toBe("INTERNAL_ERROR");
    expect(text).not.toContain("secret");
    expect(text).not.toContain("exploded");
  });

  it("blocks the 6th request from one IP within the window (rate limit)", async () => {
    for (let i = 0; i < 5; i++) expect((await signup(body)).status).toBe(201);
    const response = await signup(body);
    expect(response.status).toBe(429);
    expect((await response.json()).error.code).toBe("RATE_LIMITED");
  });

  it("does not affect a different IP (rate limit)", async () => {
    for (let i = 0; i < 6; i++) await signup(body, "203.0.113.1");
    expect((await signup(body, "203.0.113.2")).status).toBe(201);
  });

  it("rate limits before parsing the body (rate limit)", async () => {
    for (let i = 0; i < 5; i++) await signup(body);
    const response = await signup(undefined, "203.0.113.1", "{not json");
    expect(response.status).toBe(429);
  });
});
