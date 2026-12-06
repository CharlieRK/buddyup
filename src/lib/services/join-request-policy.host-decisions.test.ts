// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  DECISION_RATE_LIMIT,
  HOST_LIST_RATE_LIMIT,
  PATCH_AGGREGATE_RATE_LIMIT,
  WITHDRAW_RATE_LIMIT,
} from "@/lib/services/join-request-policy";

const TEN_MINUTES = 10 * 60 * 1000;

describe("host decision rate limit policy (US-08 security)", () => {
  it("limits approve and decline to 60 per 10 minutes per host (US-08 security)", () => {
    expect(DECISION_RATE_LIMIT).toEqual({ limit: 60, windowMs: TEN_MINUTES });
  });

  it("limits every PATCH, valid or not, to 100 per 10 minutes per user (US-08 security)", () => {
    expect(PATCH_AGGREGATE_RATE_LIMIT).toEqual({ limit: 100, windowMs: TEN_MINUTES });
  });

  it("limits the host's request list to 120 reads per 10 minutes per user (US-08 security)", () => {
    expect(HOST_LIST_RATE_LIMIT).toEqual({ limit: 120, windowMs: TEN_MINUTES });
  });

  it("keeps the withdraw limit at 30 as its own bucket (US-08 security)", () => {
    expect(WITHDRAW_RATE_LIMIT).toEqual({ limit: 30, windowMs: TEN_MINUTES });
  });
});
