// @vitest-environment node
import { describe, expect, it } from "vitest";
import { loginSchema } from "@/lib/validation/auth";

// 254 characters, valid shape: 64-char local part, labels of at most 63 characters.
const LONG_DOMAIN = `${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(61)}`;
const EMAIL_254 = `${"a".repeat(64)}@${LONG_DOMAIN}`;
const EMAIL_255 = `${"a".repeat(64)}@${LONG_DOMAIN}d`;

describe("loginSchema input limits", () => {
  it("accepts an email of exactly 254 characters (security)", () => {
    expect(EMAIL_254).toHaveLength(254);
    expect(loginSchema.safeParse({ email: EMAIL_254, password: "x" }).success).toBe(true);
  });

  it("rejects an email longer than 254 characters (security)", () => {
    expect(EMAIL_255).toHaveLength(255);
    expect(loginSchema.safeParse({ email: EMAIL_255, password: "x" }).success).toBe(false);
  });

  it("accepts a 72-byte password (security)", () => {
    expect(loginSchema.safeParse({ email: "ada@northeastern.edu", password: "a".repeat(72) }).success).toBe(true);
  });

  it("rejects a 73-byte password (security)", () => {
    expect(loginSchema.safeParse({ email: "ada@northeastern.edu", password: "a".repeat(73) }).success).toBe(false);
  });

  it("counts bytes, not characters: 36 two-byte characters pass, 37 fail (security)", () => {
    expect(loginSchema.safeParse({ email: "ada@northeastern.edu", password: "é".repeat(36) }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "ada@northeastern.edu", password: "é".repeat(37) }).success).toBe(false);
  });

  it("still trims and lowercases the email and keeps the password untouched (US-02 AC1)", () => {
    const result = loginSchema.safeParse({ email: "  ADA@Northeastern.edu ", password: " pw " });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toEqual({ email: "ada@northeastern.edu", password: " pw " });
  });

  it("still rejects an empty password (US-02 AC2)", () => {
    expect(loginSchema.safeParse({ email: "ada@northeastern.edu", password: "" }).success).toBe(false);
  });
});
