import { describe, expect, it } from "vitest";
import { campusDayEnd, formatStartTime } from "@/lib/time/campus-time";

// Campus time is America/New_York (EST = UTC−5, EDT = UTC−4).
describe("campusDayEnd", () => {
  const now = new Date("2026-12-02T15:00:00Z"); // Wed 10:00 AM EST

  it("ends today at the next campus midnight (US-05 AC3, Today)", () => {
    expect(campusDayEnd(now, 0).toISOString()).toBe("2026-12-03T05:00:00.000Z");
  });

  it("ends 'this week' after the 7th campus day, counting today (US-05 AC3, This week)", () => {
    expect(campusDayEnd(now, 6).toISOString()).toBe("2026-12-09T05:00:00.000Z");
  });

  it("uses campus time, not UTC, late in the evening (US-05 AC3)", () => {
    // 11:30 PM EST on Dec 2 is already Dec 3 in UTC, but still Dec 2 on campus.
    expect(campusDayEnd(new Date("2026-12-03T04:30:00Z"), 0).toISOString()).toBe(
      "2026-12-03T05:00:00.000Z",
    );
  });

  it("follows the switch to daylight saving time (US-05 AC3)", () => {
    // Sat Mar 7 2026, 10:00 AM EST; DST starts Sun Mar 8, so Mar 14 starts at 04:00 UTC.
    expect(campusDayEnd(new Date("2026-03-07T15:00:00Z"), 6).toISOString()).toBe(
      "2026-03-14T04:00:00.000Z",
    );
  });
});

describe("formatStartTime", () => {
  const now = new Date("2026-12-02T15:00:00Z"); // Wed Dec 2, 10:00 AM EST

  it("says Today for a start later today (US-05 AC2)", () => {
    expect(formatStartTime(new Date("2026-12-02T21:00:00Z"), now)).toBe("Today, 4:00 PM");
  });

  it("uses the weekday within the next 6 days (US-05 AC2)", () => {
    expect(formatStartTime(new Date("2026-12-04T23:30:00Z"), now)).toBe("Fri, 6:30 PM");
  });

  it("adds the date further out (US-05 AC2)", () => {
    expect(formatStartTime(new Date("2026-12-12T23:30:00Z"), now)).toBe("Sat, Dec 12, 6:30 PM");
  });
});
