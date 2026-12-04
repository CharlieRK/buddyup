import { describe, expect, it } from "vitest";
import { REPORT_RATE_LIMIT } from "@/lib/services/report-policy";

describe("REPORT_RATE_LIMIT", () => {
  it("allows 10 reports per user in 10 minutes (security)", () => {
    expect(REPORT_RATE_LIMIT).toEqual({ limit: 10, windowMs: 600000 });
  });
});
