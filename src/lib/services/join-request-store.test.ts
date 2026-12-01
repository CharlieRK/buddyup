import { describe, expect, it } from "vitest";
import { getJoinRequestStore } from "@/lib/services/join-request-store";

describe("getJoinRequestStore", () => {
  // Same fail-closed pattern as getUserStore(): no fake store until the database exists (TODO #1).
  it("fails closed until the database is wired up (security)", () => {
    expect(() => getJoinRequestStore()).toThrow();
  });
});
