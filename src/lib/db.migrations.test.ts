// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const PRISMA = path.join(process.cwd(), "prisma");
const schema = readFileSync(path.join(PRISMA, "schema.prisma"), "utf8");
const migrationsSql = readdirSync(path.join(PRISMA, "migrations"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => readFileSync(path.join(PRISMA, "migrations", entry.name, "migration.sql"), "utf8"))
  .join("\n");

function modelBlock(name: string): string {
  return new RegExp(`model ${name} \\{[\\s\\S]*?\\n\\}`).exec(schema)?.[0] ?? "";
}

// Request to join counts the user's PENDING requests inside a Serializable transaction (#10).
// Without this index Postgres takes coarse predicate locks and raises spurious P2034s (review on #36).
describe("JoinRequest (userId, status) index", () => {
  it("is declared in the schema", () => {
    expect(modelBlock("JoinRequest")).toMatch(/@@index\(\[userId, status\]\)/);
  });

  it("is created by a migration", () => {
    expect(migrationsSql).toMatch(/CREATE INDEX "JoinRequest_userId_status_idx" ON "JoinRequest"\("userId", "status"\)/);
  });

  it("is added in a new migration, so the applied init migration stays unchanged", () => {
    const init = readFileSync(path.join(PRISMA, "migrations", "20261202011128_init", "migration.sql"), "utf8");
    expect(init).not.toContain("JoinRequest_userId_status_idx");
  });
});
