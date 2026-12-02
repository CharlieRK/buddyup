import { describe, expect, it } from "vitest";
import { assertSeedAllowed, resolveSeedPassword } from "@/lib/seed/seed-config";

describe("resolveSeedPassword (#20)", () => {
  it("uses SEED_PASSWORD when it is set", () => {
    expect(resolveSeedPassword({ SEED_PASSWORD: "seed-pass-123", E2E_PASSWORD: "e2e-pass-123" })).toBe(
      "seed-pass-123",
    );
  });

  it("falls back to E2E_PASSWORD, so the E2E specs and the seed share one value", () => {
    expect(resolveSeedPassword({ E2E_PASSWORD: "e2e-pass-123" })).toBe("e2e-pass-123");
  });

  it("refuses to run without a password, and never invents one", () => {
    expect(() => resolveSeedPassword({})).toThrow(/SEED_PASSWORD/);
    expect(() => resolveSeedPassword({ SEED_PASSWORD: "", E2E_PASSWORD: "" })).toThrow(/SEED_PASSWORD/);
  });

  it("requires at least 8 characters, like sign-up (US-01 AC3), without echoing the password", () => {
    let message = "";
    try {
      resolveSeedPassword({ SEED_PASSWORD: "short1" });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toMatch(/8 characters/);
    expect(message).not.toContain("short1");
  });
});

describe("assertSeedAllowed (#20, dev/preview only)", () => {
  it("allows local development and Vercel previews", () => {
    expect(() => assertSeedAllowed({})).not.toThrow();
    expect(() => assertSeedAllowed({ VERCEL_ENV: "preview" })).not.toThrow();
    expect(() => assertSeedAllowed({ VERCEL_ENV: "development" })).not.toThrow();
  });

  it("refuses Vercel production", () => {
    expect(() => assertSeedAllowed({ VERCEL_ENV: "production" })).toThrow(/production/);
  });
});
