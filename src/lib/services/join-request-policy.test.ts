// @vitest-environment node
import { describe, expect, it } from "vitest";
import { JOIN_RATE_LIMIT, MAX_PENDING_REQUESTS, WITHDRAW_RATE_LIMIT, isValidResourceId } from "@/lib/services/join-request-policy";

describe("join request policy (security)", () => {
  it("documents the limits as constants", () => {
    expect(MAX_PENDING_REQUESTS).toBe(20);
    expect(JOIN_RATE_LIMIT).toEqual({ limit: 10, windowMs: 10 * 60 * 1000 });
    expect(WITHDRAW_RATE_LIMIT).toEqual({ limit: 30, windowMs: 10 * 60 * 1000 });
  });

  it.each(["abc123", "cmabc123def456ghi789jkl0m", "a-b_c", "A".repeat(64)])("accepts the id %s", (id) => {
    expect(isValidResourceId(id)).toBe(true);
  });

  it.each(["", " ", "a b", "a/b", "../x", "a%00", "x".repeat(65), "id;drop", "ünï", "a\nb"])("rejects the id %j", (id) => {
    expect(isValidResourceId(id)).toBe(false);
  });
});
