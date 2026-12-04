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

// Review on #43: refusing only VERCEL_ENV=production isn't enough, because it is normally unset
// locally. The seed creates an ADMIN with a shared password, so the target must be allowed
// explicitly: a local server, a database named for dev/preview/local/test, or an opt-in naming it.
describe("assertSeedAllowed (#20, dev/preview only)", () => {
  const SECRET = "s3cret-pw";
  const NEON = "ep-quiet-forest-123456.us-east-2.aws.neon.tech";
  const url = (host: string, name: string) => `postgresql://app:${SECRET}@${host}/${name}?sslmode=require`;

  function messageOf(run: () => unknown): string {
    try {
      run();
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
    throw new Error("expected it to throw");
  }

  it("allows a database on this machine", () => {
    expect(() => assertSeedAllowed({ DATABASE_URL: url("localhost:5432", "buddyup") })).not.toThrow();
    expect(() => assertSeedAllowed({ DATABASE_URL: url("127.0.0.1", "app") })).not.toThrow();
    expect(() => assertSeedAllowed({ DATABASE_URL: url("[::1]:5432", "app") })).not.toThrow();
  });

  it("allows a database named for dev, preview, local or test", () => {
    for (const name of ["buddyup_dev", "preview-42", "local", "buddyup_test", "DEV"]) {
      expect(() => assertSeedAllowed({ DATABASE_URL: url(NEON, name), VERCEL_ENV: "preview" })).not.toThrow();
    }
  });

  it("needs dev, preview, local or test as a whole word in the name, not inside another word", () => {
    for (const name of ["latest", "devices", "contest_prod", "localhost_prod"]) {
      expect(() => assertSeedAllowed({ DATABASE_URL: url(NEON, name) })).toThrow(/SEED_DATABASE/);
    }
  });

  it("allows another database only when SEED_DATABASE names its host and database", () => {
    expect(() => assertSeedAllowed({ DATABASE_URL: url(NEON, "neondb"), SEED_DATABASE: `${NEON}/neondb` })).not.toThrow();
  });

  it("matches SEED_DATABASE on the direct host, so the pooled URL works too", () => {
    const pooled = NEON.replace("ep-quiet-forest-123456", "ep-quiet-forest-123456-pooler");
    expect(() => assertSeedAllowed({ DATABASE_URL: url(pooled, "neondb"), SEED_DATABASE: `${NEON}/neondb` })).not.toThrow();
  });

  it("refuses a remote database that isn't named for dev and has no matching SEED_DATABASE", () => {
    expect(() => assertSeedAllowed({ DATABASE_URL: url(NEON, "neondb") })).toThrow(/SEED_DATABASE/);
    expect(() =>
      assertSeedAllowed({ DATABASE_URL: url(NEON, "neondb"), SEED_DATABASE: "ep-other-999.us-east-2.aws.neon.tech/neondb" }),
    ).toThrow(/SEED_DATABASE/);
    expect(() => assertSeedAllowed({ DATABASE_URL: url(NEON, "neondb"), SEED_DATABASE: "neondb" })).toThrow(/SEED_DATABASE/);
  });

  it("refuses Vercel production, even with SEED_DATABASE", () => {
    expect(() => assertSeedAllowed({ VERCEL_ENV: "production", DATABASE_URL: url("localhost", "buddyup_dev") })).toThrow(
      /production/,
    );
    expect(() =>
      assertSeedAllowed({ VERCEL_ENV: "production", DATABASE_URL: url(NEON, "neondb"), SEED_DATABASE: `${NEON}/neondb` }),
    ).toThrow(/production/);
  });

  it("refuses NODE_ENV=production", () => {
    expect(() => assertSeedAllowed({ NODE_ENV: "production", DATABASE_URL: url("localhost", "buddyup_dev") })).toThrow(
      /production/,
    );
  });

  it("refuses a missing or non-Postgres DATABASE_URL", () => {
    expect(() => assertSeedAllowed({})).toThrow(/DATABASE_URL/);
    expect(() => assertSeedAllowed({ DATABASE_URL: "not a url" })).toThrow(/DATABASE_URL/);
  });

  it("never puts the URL, host or password in its message", () => {
    for (const env of [
      { DATABASE_URL: url(NEON, "neondb") },
      { DATABASE_URL: url(NEON, "neondb"), VERCEL_ENV: "production" },
      { DATABASE_URL: `postgresql://app:${SECRET}@${NEON}` },
    ]) {
      const message = messageOf(() => assertSeedAllowed(env));
      expect(message).not.toContain(SECRET);
      expect(message).not.toContain(NEON);
    }
  });
});
