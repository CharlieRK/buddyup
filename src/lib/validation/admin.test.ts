import { describe, expect, it } from "vitest";
import {
  resolveReportSchema,
  updateUserStatusSchema,
  type ResolveReportInput,
  type UpdateUserStatusInput,
} from "@/lib/validation/admin";

describe("resolveReportSchema", () => {
  it.each(["DISMISS", "REMOVE_ACTIVITY", "SUSPEND_USER"] as const)(
    "accepts action %s (US-13 AC3)",
    (action) => {
      const parsed: ResolveReportInput = resolveReportSchema.parse({ action });
      expect(parsed).toEqual({ action });
    },
  );

  it("rejects an unknown action with an action field error (US-13 AC3)", () => {
    const result = resolveReportSchema.safeParse({ action: "DELETE_EVERYTHING" });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues[0]?.path).toEqual(["action"]);
  });

  it("rejects a missing action (US-13 AC3)", () => {
    expect(resolveReportSchema.safeParse({}).success).toBe(false);
  });

  it("rejects a lowercase action (US-13 AC3)", () => {
    expect(resolveReportSchema.safeParse({ action: "dismiss" }).success).toBe(false);
  });

  it("rejects extra keys such as status or resolvedById (security)", () => {
    expect(resolveReportSchema.safeParse({ action: "DISMISS", status: "ACTIONED" }).success).toBe(false);
    expect(resolveReportSchema.safeParse({ action: "DISMISS", resolvedById: "evil" }).success).toBe(false);
  });

  it.each([null, "DISMISS", 5, []])("rejects a non-object body %j (security)", (body) => {
    expect(resolveReportSchema.safeParse(body).success).toBe(false);
  });
});

describe("updateUserStatusSchema", () => {
  it.each(["ACTIVE", "SUSPENDED"] as const)("accepts status %s (US-13 AC3)", (status) => {
    const parsed: UpdateUserStatusInput = updateUserStatusSchema.parse({ status });
    expect(parsed).toEqual({ status });
  });

  it("rejects an unknown status with a status field error (US-13 AC3)", () => {
    const result = updateUserStatusSchema.safeParse({ status: "BANNED" });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues[0]?.path).toEqual(["status"]);
  });

  it("rejects a missing status (US-13 AC3)", () => {
    expect(updateUserStatusSchema.safeParse({}).success).toBe(false);
  });

  it("rejects extra keys such as role (security)", () => {
    expect(updateUserStatusSchema.safeParse({ status: "ACTIVE", role: "ADMIN" }).success).toBe(false);
  });
});
