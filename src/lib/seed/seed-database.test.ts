import { compare, getRounds } from "bcryptjs";
import { describe, expect, it } from "vitest";
import { hashSeedPassword } from "@/lib/seed/seed-database";

describe("hashSeedPassword (#20)", () => {
  it("returns a bcrypt hash with cost >= 10 that verifies the password (AGENTS.md §7)", async () => {
    const hashed = await hashSeedPassword("seed-test-password");

    expect(hashed).not.toContain("seed-test-password");
    expect(getRounds(hashed)).toBeGreaterThanOrEqual(10);
    expect(await compare("seed-test-password", hashed)).toBe(true);
  });
});
