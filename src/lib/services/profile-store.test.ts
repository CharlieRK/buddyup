// @vitest-environment node
import { describe, expect, it } from "vitest";
import { getProfileStore } from "@/lib/services/profile-store";

describe("getProfileStore", () => {
  it("fails closed until a real store is configured (security)", () => {
    expect(() => getProfileStore()).toThrow();
  });
});
