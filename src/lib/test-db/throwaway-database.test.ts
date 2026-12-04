// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { assertThrowawayDatabase, migrateThrowawayDatabase } from "@/lib/test-db/throwaway-database";

// The real-database suites wipe every table, so they must refuse anything that isn't clearly a
// throwaway test database (review on #36 and #43).
const SECRET = "s3cret-pw";
const HOST = "db.internal.example";
const url = (name: string, host = HOST) => `postgresql://app:${SECRET}@${host}:5432/${name}?sslmode=require`;

function messageOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error("expected it to throw");
}

describe("assertThrowawayDatabase", () => {
  it("returns the URL of a database whose name says test", () => {
    expect(assertThrowawayDatabase({ TEST_DATABASE_URL: url("buddyup_test"), DATABASE_URL: url("buddyup") })).toBe(
      url("buddyup_test"),
    );
    expect(assertThrowawayDatabase({ TEST_DATABASE_URL: url("TEST-ci") })).toBe(url("TEST-ci"));
  });

  it("refuses when TEST_DATABASE_URL is missing or empty", () => {
    expect(() => assertThrowawayDatabase({})).toThrow(/TEST_DATABASE_URL is not set/);
    expect(() => assertThrowawayDatabase({ TEST_DATABASE_URL: "  " })).toThrow(/TEST_DATABASE_URL is not set/);
  });

  it("refuses the same database as DATABASE_URL, even named test", () => {
    const same = url("buddyup_test");
    expect(() => assertThrowawayDatabase({ TEST_DATABASE_URL: same, DATABASE_URL: same })).toThrow(
      /same database as DATABASE_URL/,
    );
  });

  it("treats other credentials or options on the same host and database as the same database", () => {
    const other = `postgresql://admin:other@${HOST}:5432/buddyup_test`;
    expect(() => assertThrowawayDatabase({ TEST_DATABASE_URL: url("buddyup_test"), DATABASE_URL: other })).toThrow(
      /same database as DATABASE_URL/,
    );
  });

  it("refuses the same database as DATABASE_URL when one URL is Neon's pooled host and the other the direct one", () => {
    const direct = "postgresql://a:b@ep-x-1.us-east-2.aws.neon.tech/buddyup_test";
    const pooled = "postgresql://c:d@ep-x-1-pooler.us-east-2.aws.neon.tech/buddyup_test?sslmode=require";
    expect(() => assertThrowawayDatabase({ TEST_DATABASE_URL: direct, DATABASE_URL: pooled })).toThrow(
      /same database as DATABASE_URL/,
    );
  });

  it("refuses the same database as DIRECT_DATABASE_URL, pooled or direct", () => {
    const direct = "postgresql://a:b@ep-x-1.us-east-2.aws.neon.tech/buddyup_test";
    const pooled = "postgresql://c:d@ep-x-1-pooler.us-east-2.aws.neon.tech/buddyup_test";
    expect(() => assertThrowawayDatabase({ TEST_DATABASE_URL: direct, DIRECT_DATABASE_URL: direct })).toThrow(
      /same database as DIRECT_DATABASE_URL/,
    );
    expect(() => assertThrowawayDatabase({ TEST_DATABASE_URL: pooled, DIRECT_DATABASE_URL: direct })).toThrow(
      /same database as DIRECT_DATABASE_URL/,
    );
  });

  it("accepts test as a whole word in the name and refuses names that only contain it", () => {
    for (const name of ["test", "buddyup_test", "buddyup-test-2", "TEST-ci"]) {
      expect(assertThrowawayDatabase({ TEST_DATABASE_URL: url(name) })).toBe(url(name));
    }
    for (const name of ["latest", "contest", "buddyuptest", "testdb"]) {
      expect(() => assertThrowawayDatabase({ TEST_DATABASE_URL: url(name) })).toThrow(/name must contain "test"/);
    }
  });

  it("refuses a database whose name doesn't say test", () => {
    expect(() => assertThrowawayDatabase({ TEST_DATABASE_URL: url("buddyup") })).toThrow(/name must contain "test"/);
    expect(() => assertThrowawayDatabase({ TEST_DATABASE_URL: url("neondb") })).toThrow(/name must contain "test"/);
  });

  it("refuses a URL that isn't a Postgres URL", () => {
    expect(() => assertThrowawayDatabase({ TEST_DATABASE_URL: "not a url" })).toThrow(/not a Postgres URL/);
    expect(() => assertThrowawayDatabase({ TEST_DATABASE_URL: "mysql://u:p@h/test" })).toThrow(/not a Postgres URL/);
  });

  it("never puts the URL, host or password in its message", () => {
    const messages = [
      messageOf(() => assertThrowawayDatabase({ TEST_DATABASE_URL: url("prod") })),
      messageOf(() => assertThrowawayDatabase({ TEST_DATABASE_URL: url("x_test"), DATABASE_URL: url("x_test") })),
      messageOf(() => assertThrowawayDatabase({ TEST_DATABASE_URL: `postgresql://app:${SECRET}@${HOST}` })),
    ];
    for (const message of messages) {
      expect(message).not.toContain(SECRET);
      expect(message).not.toContain(HOST);
    }
  });
});

describe("migrateThrowawayDatabase", () => {
  it("runs prisma migrate deploy with DATABASE_URL set to the test database", () => {
    const run = vi.fn();
    migrateThrowawayDatabase(url("buddyup_test"), run);
    expect(run).toHaveBeenCalledWith(
      "npx prisma migrate deploy",
      expect.objectContaining({
        stdio: "pipe",
        env: expect.objectContaining({ DATABASE_URL: url("buddyup_test") }),
      }),
    );
  });

  it("points DIRECT_DATABASE_URL at the test database too, because the Prisma CLI prefers it (#3)", () => {
    const before = process.env.DIRECT_DATABASE_URL;
    process.env.DIRECT_DATABASE_URL = "postgresql://a:b@ep-dev-1.example.neon.tech/neondb";
    try {
      const run = vi.fn();
      migrateThrowawayDatabase(url("buddyup_test"), run);
      expect(run).toHaveBeenCalledWith(
        "npx prisma migrate deploy",
        expect.objectContaining({
          env: expect.objectContaining({ DATABASE_URL: url("buddyup_test"), DIRECT_DATABASE_URL: url("buddyup_test") }),
        }),
      );
    } finally {
      if (before === undefined) delete process.env.DIRECT_DATABASE_URL;
      else process.env.DIRECT_DATABASE_URL = before;
    }
  });

  it("hides Prisma's error, which names the host and user, behind a generic one", () => {
    const run = vi.fn(() => {
      throw new Error(`P1001: Can't reach database server at ${HOST}:5432 as app`);
    });
    const message = messageOf(() => migrateThrowawayDatabase(url("buddyup_test"), run));
    expect(message).toMatch(/Couldn't apply the migrations to the test database/);
    expect(message).not.toContain(HOST);
  });
});
