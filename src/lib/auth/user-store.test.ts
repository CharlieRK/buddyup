// @vitest-environment node
import { describe, expect, it } from "vitest";
import { getUserStore } from "@/lib/auth/user-store";

describe("getUserStore", () => {
  it("fails closed until the database exists, with no fake store (security)", () => {
    // TODO(#1) lands the real store; until then no in-memory users may exist.
    expect(() => getUserStore()).toThrow(Error);
  });
});
