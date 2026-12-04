// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  PROFILE_MAX_BODY_BYTES,
  PROFILE_READ_RATE_LIMIT,
  PROFILE_UPDATE_RATE_LIMIT,
  PROFILE_VIEW_RATE_LIMIT,
} from "@/lib/services/profile-policy";

describe("profile policy (security)", () => {
  it("allows 30 updates and 120 reads or views per 10 minutes, with a 4 KB body cap", () => {
    const tenMinutes = 10 * 60 * 1000;
    expect(PROFILE_UPDATE_RATE_LIMIT).toEqual({ limit: 30, windowMs: tenMinutes });
    expect(PROFILE_READ_RATE_LIMIT).toEqual({ limit: 120, windowMs: tenMinutes });
    expect(PROFILE_VIEW_RATE_LIMIT).toEqual({ limit: 120, windowMs: tenMinutes });
    expect(PROFILE_MAX_BODY_BYTES).toBe(4096);
  });
});
