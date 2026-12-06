import { describe, expect, it } from "vitest";
import { loginSchema, signupSchema } from "@/lib/validation/auth";

const valid = { name: "Ada Lovelace", email: "ada@northeastern.edu", password: "correct horse" };

function firstMessage(result: ReturnType<typeof signupSchema.safeParse>, field: string) {
  if (result.success) return undefined;
  return result.error.issues.find((issue) => issue.path[0] === field)?.message;
}

describe("signupSchema length limits", () => {
  it("accepts a name of exactly 60 characters (US-01 AC1)", () => {
    expect(signupSchema.safeParse({ ...valid, name: "a".repeat(60) }).success).toBe(true);
  });

  it("rejects a name longer than 60 characters (US-01 AC1)", () => {
    const result = signupSchema.safeParse({ ...valid, name: "a".repeat(61) });
    expect(result.success).toBe(false);
    expect(firstMessage(result, "name")).toBe("Use 60 characters or fewer.");
  });

  it("rejects an email longer than 254 characters (US-01 AC2)", () => {
    const local = "a".repeat(255 - "@northeastern.edu".length);
    const result = signupSchema.safeParse({ ...valid, email: `${local}@northeastern.edu` });
    expect(result.success).toBe(false);
    expect(
      result.success ? [] : result.error.issues.filter((i) => i.path[0] === "email").map((i) => i.message),
    ).toContain("Use 254 characters or fewer.");
  });
});

describe("loginSchema", () => {
  it("trims and lowercases the email (US-01 AC5)", () => {
    const result = loginSchema.safeParse({ email: "  Ada@Northeastern.EDU ", password: "x" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("ada@northeastern.edu");
  });

  it("rejects an invalid email (US-01 AC5)", () => {
    expect(loginSchema.safeParse({ email: "not-an-email", password: "x" }).success).toBe(false);
  });

  it("rejects an empty password (US-01 AC5)", () => {
    expect(loginSchema.safeParse({ email: "ada@northeastern.edu", password: "" }).success).toBe(false);
  });

  it("does not trim the password (security)", () => {
    const result = loginSchema.safeParse({ email: "ada@northeastern.edu", password: "  pw  " });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.password).toBe("  pw  ");
  });

  it("rejects non-string values (security)", () => {
    expect(loginSchema.safeParse({ email: 1, password: {} }).success).toBe(false);
  });
});
