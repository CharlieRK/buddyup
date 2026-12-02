import { describe, expect, it } from "vitest";
import { parseFeedQuery } from "@/lib/validation/activity-feed";

describe("parseFeedQuery", () => {
  it("defaults to all upcoming activities in every category (US-05 AC3)", () => {
    expect(parseFeedQuery({})).toEqual({ success: true, data: { date: "all" } });
  });

  it("accepts a category and a date window (US-05 AC3)", () => {
    expect(parseFeedQuery({ category: "SPORTS", date: "week" })).toEqual({
      success: true,
      data: { category: "SPORTS", date: "week" },
    });
  });

  it("treats empty values as not set (US-05 AC3)", () => {
    expect(parseFeedQuery({ category: "", date: "" })).toEqual({ success: true, data: { date: "all" } });
  });

  it("takes the first value of a repeated parameter (US-05 AC3)", () => {
    expect(parseFeedQuery({ category: ["FOOD", "STUDY"] })).toEqual({
      success: true,
      data: { category: "FOOD", date: "all" },
    });
  });

  it("rejects an unknown category or date window with field errors (US-05 AC3)", () => {
    const result = parseFeedQuery({ category: "PARTY", date: "month" });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.fields.category?.[0]).toBe("Pick one of the listed categories.");
    expect(result.fields.date?.[0]).toBe("Use today, week or all.");
  });
});
