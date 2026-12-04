// @vitest-environment node
import { describe, expect, it } from "vitest";
import { getAdminStore } from "@/lib/services/admin-store";

describe("getAdminStore", () => {
  it("fails closed until a real store is configured (security)", () => {
    expect(() => getAdminStore()).toThrow(/Admin store is not configured/);
  });
});
