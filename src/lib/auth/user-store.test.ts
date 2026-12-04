// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  db: { user: { findUnique: vi.fn(), create: vi.fn() } },
}));

import { db } from "@/lib/db";
import { getUserStore } from "@/lib/auth/user-store";

// The fail-closed placeholder from #4 is replaced by the real store now that lib/db.ts exists
// (its own TODO(#1)). These tests keep the security rule it protected: secrets are only
// loaded where a password has to be checked.
describe("getUserStore (#1)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("looks a user up by email with the password hash, for sign-in", async () => {
    await getUserStore().findByEmail("a@northeastern.edu");
    const args = vi.mocked(db.user.findUnique).mock.calls[0][0];
    expect(args.where).toEqual({ email: "a@northeastern.edu" });
    expect(args.select).toMatchObject({ id: true, role: true, status: true, passwordHash: true });
  });

  it("never loads the password hash for the per-request session lookup (security)", async () => {
    await getUserStore().findById("user-1");
    const args = vi.mocked(db.user.findUnique).mock.calls[0][0];
    expect(args.where).toEqual({ id: "user-1" });
    expect(args.select).not.toHaveProperty("passwordHash");
    expect(args.select).toMatchObject({ id: true, role: true, status: true });
  });

  it("creates a user and returns no password hash", async () => {
    await getUserStore().create({ name: "A", email: "a@northeastern.edu", passwordHash: "h" });
    const args = vi.mocked(db.user.create).mock.calls[0][0];
    expect(args.data).toEqual({ name: "A", email: "a@northeastern.edu", passwordHash: "h" });
    expect(args.select).not.toHaveProperty("passwordHash");
  });
});
