// @vitest-environment node
import { describe, expect, it } from "vitest";
import { getReportStore } from "@/lib/services/report-store";

describe("getReportStore", () => {
  it("fails closed until a real store is configured (security)", () => {
    expect(() => getReportStore()).toThrow(/Report store is not configured/);
  });
});
