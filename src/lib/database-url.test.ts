import { describe, expect, it } from "vitest";
import { isSameDatabase, parseDatabaseUrl } from "@/lib/database-url";

// One way to tell whether two connection strings reach the same database, shared by the test
// database guard and the seed guard (review on #36). Neon gives each branch a pooled host
// (`ep-x-pooler.…`) and a direct host (`ep-x.…`) for the same database.
describe("parseDatabaseUrl", () => {
  it("reads host, port and database name, ignoring credentials and options", () => {
    expect(parseDatabaseUrl("postgresql://app:pw@DB.example.com:6543/buddyup_test?sslmode=require")).toEqual({
      host: "db.example.com",
      port: "6543",
      name: "buddyup_test",
    });
    expect(parseDatabaseUrl("postgres://app@localhost/app")).toEqual({ host: "localhost", port: "5432", name: "app" });
  });

  it("normalises a Neon pooled host to its direct host", () => {
    expect(parseDatabaseUrl("postgresql://a:b@ep-young-band-123-pooler.c-2.us-east-1.aws.neon.tech/neondb")?.host).toBe(
      "ep-young-band-123.c-2.us-east-1.aws.neon.tech",
    );
  });

  it("strips the brackets of an IPv6 host", () => {
    expect(parseDatabaseUrl("postgresql://a:b@[::1]:5432/x")?.host).toBe("::1");
  });

  it("returns null for anything that isn't a Postgres URL", () => {
    expect(parseDatabaseUrl(undefined)).toBeNull();
    expect(parseDatabaseUrl("  ")).toBeNull();
    expect(parseDatabaseUrl("not a url")).toBeNull();
    expect(parseDatabaseUrl("mysql://u:p@h/test")).toBeNull();
  });
});

describe("isSameDatabase", () => {
  const POOLED = "postgresql://a:b@ep-x-1-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require";
  const DIRECT = "postgresql://other:c@ep-x-1.us-east-2.aws.neon.tech/neondb";

  function same(a: string, b: string): boolean {
    const left = parseDatabaseUrl(a);
    const right = parseDatabaseUrl(b);
    if (!left || !right) throw new Error("bad fixture");
    return isSameDatabase(left, right);
  }

  it("treats the pooled and the direct host of one Neon database as the same database", () => {
    expect(same(POOLED, DIRECT)).toBe(true);
  });

  it("tells apart other databases, hosts and ports", () => {
    expect(same(DIRECT, DIRECT.replace("/neondb", "/buddyup_test"))).toBe(false);
    expect(same(DIRECT, DIRECT.replace("ep-x-1", "ep-y-2"))).toBe(false);
    expect(same("postgresql://a@localhost:5432/x", "postgresql://a@localhost:5433/x")).toBe(false);
  });
});
