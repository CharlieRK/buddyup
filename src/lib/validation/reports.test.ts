import { describe, expect, it } from "vitest";
import {
  REPORT_DETAILS_MAX_LENGTH,
  REPORT_REASONS,
  REPORT_REASON_LABELS,
  createReportSchema,
} from "@/lib/validation/reports";

const valid = { targetType: "ACTIVITY", targetId: "act1", reason: "SPAM" } as const;

describe("report constants", () => {
  it("offers the reasons Spam, Harassment, Unsafe and Other (US-12 AC2)", () => {
    expect(REPORT_REASONS).toEqual(["SPAM", "HARASSMENT", "UNSAFE", "OTHER"]);
    expect(REPORT_REASON_LABELS).toEqual({
      SPAM: "Spam",
      HARASSMENT: "Harassment",
      UNSAFE: "Unsafe",
      OTHER: "Other",
    });
  });

  it("limits details to 500 characters (US-12 AC2)", () => {
    expect(REPORT_DETAILS_MAX_LENGTH).toBe(500);
  });
});

describe("createReportSchema", () => {
  it("accepts a report without details (US-12 AC2)", () => {
    expect(createReportSchema.parse(valid)).toEqual(valid);
  });

  it.each(["ACTIVITY", "USER"])("accepts target type %s (US-12 AC1)", (targetType) => {
    expect(createReportSchema.safeParse({ ...valid, targetType }).success).toBe(true);
  });

  it.each(REPORT_REASONS)("accepts reason %s (US-12 AC2)", (reason) => {
    expect(createReportSchema.safeParse({ ...valid, reason }).success).toBe(true);
  });

  it("rejects an unknown reason with a reason field error (US-12 AC2)", () => {
    const result = createReportSchema.safeParse({ ...valid, reason: "RUDE" });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues[0]?.path).toEqual(["reason"]);
  });

  it("rejects a missing reason (US-12 AC2)", () => {
    expect(createReportSchema.safeParse({ targetType: "ACTIVITY", targetId: "act1" }).success).toBe(false);
  });

  it("rejects an unknown target type (US-12 AC1)", () => {
    expect(createReportSchema.safeParse({ ...valid, targetType: "MESSAGE" }).success).toBe(false);
  });

  it("trims details (US-12 AC2)", () => {
    expect(createReportSchema.parse({ ...valid, details: "  rude  " }).details).toBe("rude");
  });

  it.each(["", "   ", "\n\t"])("turns empty details %j into undefined (US-12 AC2)", (details) => {
    const parsed = createReportSchema.parse({ ...valid, details });
    expect(parsed.details).toBeUndefined();
  });

  it("accepts details of exactly 500 characters (US-12 AC2)", () => {
    const details = "a".repeat(500);
    expect(createReportSchema.parse({ ...valid, details }).details).toBe(details);
  });

  it("rejects details of 501 characters with a details field error (US-12 AC2)", () => {
    const result = createReportSchema.safeParse({ ...valid, details: "a".repeat(501) });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues[0]?.path).toEqual(["details"]);
  });

  it("rejects non-string details (US-12 AC2)", () => {
    expect(createReportSchema.safeParse({ ...valid, details: 5 }).success).toBe(false);
  });

  it.each(["", "a b", "a;b", "x".repeat(65), "../x", "a/b"])(
    "rejects targetId %j (security)",
    (targetId) => {
      expect(createReportSchema.safeParse({ ...valid, targetId }).success).toBe(false);
    },
  );

  it("accepts a 64-character id with letters, digits, underscore and hyphen (US-12 AC1)", () => {
    expect(createReportSchema.safeParse({ ...valid, targetId: "A1_-".repeat(16) }).success).toBe(true);
  });

  it("rejects a missing targetId (US-12 AC1)", () => {
    expect(createReportSchema.safeParse({ targetType: "USER", reason: "SPAM" }).success).toBe(false);
  });

  it("strips unknown keys such as reporterId and status (security)", () => {
    const parsed = createReportSchema.parse({ ...valid, reporterId: "evil", status: "ACTIONED" });
    expect(parsed).toEqual(valid);
    expect(parsed).not.toHaveProperty("reporterId");
    expect(parsed).not.toHaveProperty("status");
  });
});
