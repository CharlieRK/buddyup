import { describe, expect, it } from "vitest";
import { migrationDatabaseUrl } from "@/lib/deploy/migration-url";

// Vercel's runtime DATABASE_URL is Neon's pooled (-pooler) host, but `prisma migrate deploy` needs a
// direct connection (PgBouncer in transaction mode breaks its advisory lock). #3
describe("migrationDatabaseUrl (#3)", () => {
  const POOLED = "postgresql://app:pw@ep-x-123-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require";
  const DIRECT = "postgresql://app:pw@ep-x-123.us-east-2.aws.neon.tech/neondb?sslmode=require";

  it("uses DIRECT_DATABASE_URL for migrations when it is set", () => {
    expect(migrationDatabaseUrl({ DATABASE_URL: POOLED, DIRECT_DATABASE_URL: DIRECT })).toBe(DIRECT);
  });

  it("falls back to DATABASE_URL, so local setups need only one variable", () => {
    expect(migrationDatabaseUrl({ DATABASE_URL: DIRECT })).toBe(DIRECT);
    expect(migrationDatabaseUrl({ DATABASE_URL: DIRECT, DIRECT_DATABASE_URL: "" })).toBe(DIRECT);
  });

  it("returns undefined when neither is set, so `prisma generate` still works on install", () => {
    expect(migrationDatabaseUrl({})).toBeUndefined();
    expect(migrationDatabaseUrl({ DATABASE_URL: "", DIRECT_DATABASE_URL: "" })).toBeUndefined();
  });
});
