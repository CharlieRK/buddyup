// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import type { ReportRecord, ReportStore } from "@/lib/services/report-store";
import { createReport } from "@/lib/services/reports";

const USER = { id: "u1" };
const CREATED_AT = new Date("2026-12-01T15:00:00.000Z");

const findTarget = vi.fn<ReportStore["findTarget"]>();
const findReport = vi.fn<ReportStore["findReport"]>();
const createReportRecord = vi.fn<ReportStore["createReport"]>();
const store: ReportStore = { findTarget, findReport, createReport: createReportRecord };
vi.mock("@/lib/services/report-store", () => ({ getReportStore: () => store }));

function record(overrides: Partial<ReportRecord> = {}): ReportRecord {
  return {
    id: "rep1",
    reporterId: "u1",
    targetType: "ACTIVITY",
    targetId: "act1",
    reason: "SPAM",
    details: null,
    status: "OPEN",
    resolvedById: null,
    createdAt: CREATED_AT,
    ...overrides,
  };
}

async function failure(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected a rejection");
}

beforeEach(() => {
  findTarget.mockReset();
  findReport.mockReset();
  createReportRecord.mockReset();
  findTarget.mockResolvedValue({ id: "act1", ownerId: "host1" });
  findReport.mockResolvedValue(null);
  createReportRecord.mockImplementation(async (data) =>
    record({ ...data, targetType: data.targetType, createdAt: CREATED_AT }),
  );
});

describe("createReport", () => {
  it("stores an OPEN report and returns a DTO (US-12 AC2)", async () => {
    const result = await createReport(USER, { targetType: "ACTIVITY", targetId: "act1", reason: "SPAM" });
    expect(result).toEqual({
      id: "rep1",
      targetType: "ACTIVITY",
      targetId: "act1",
      reason: "SPAM",
      status: "OPEN",
      createdAt: "2026-12-01T15:00:00.000Z",
    });
  });

  it("never returns details, reporterId or resolvedById (security)", async () => {
    const result = await createReport(USER, {
      targetType: "ACTIVITY",
      targetId: "act1",
      reason: "OTHER",
      details: "private note",
    });
    expect(result).not.toHaveProperty("details");
    expect(result).not.toHaveProperty("reporterId");
    expect(result).not.toHaveProperty("resolvedById");
    expect(JSON.stringify(result)).not.toContain("private note");
  });

  it("saves the details when given (US-12 AC2)", async () => {
    await createReport(USER, { targetType: "ACTIVITY", targetId: "act1", reason: "OTHER", details: "spammy" });
    expect(createReportRecord).toHaveBeenCalledWith({
      reporterId: "u1",
      targetType: "ACTIVITY",
      targetId: "act1",
      reason: "OTHER",
      details: "spammy",
    });
  });

  it("saves null details when none are given (US-12 AC2)", async () => {
    await createReport(USER, { targetType: "USER", targetId: "u9", reason: "HARASSMENT" });
    expect(createReportRecord).toHaveBeenCalledWith({
      reporterId: "u1",
      targetType: "USER",
      targetId: "u9",
      reason: "HARASSMENT",
      details: null,
    });
  });

  it("takes the reporter from the session user, never from the input (security)", async () => {
    const input = { targetType: "ACTIVITY", targetId: "act1", reason: "SPAM", reporterId: "evil" } as const;
    await createReport(USER, input);
    expect(createReportRecord.mock.calls[0]?.[0].reporterId).toBe("u1");
  });

  it("looks the target up by type and id (US-12 AC1)", async () => {
    await createReport(USER, { targetType: "USER", targetId: "u9", reason: "SPAM" });
    expect(findTarget).toHaveBeenCalledWith("USER", "u9");
    expect(findReport).toHaveBeenCalledWith("u1", "USER", "u9");
  });

  it("answers 404 NOT_FOUND for a missing target and stores nothing (US-12 AC1)", async () => {
    findTarget.mockResolvedValue(null);
    const error = await failure(createReport(USER, { targetType: "ACTIVITY", targetId: "nope", reason: "SPAM" }));
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(createReportRecord).not.toHaveBeenCalled();
  });

  it("answers 403 FORBIDDEN when reporting your own activity (US-12 AC1)", async () => {
    findTarget.mockResolvedValue({ id: "act1", ownerId: "u1" });
    const error = await failure(createReport(USER, { targetType: "ACTIVITY", targetId: "act1", reason: "SPAM" }));
    expect(error).toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(createReportRecord).not.toHaveBeenCalled();
  });

  it("answers 403 FORBIDDEN when reporting your own profile (US-12 AC1)", async () => {
    findTarget.mockResolvedValue({ id: "u1", ownerId: "u1" });
    const error = await failure(createReport(USER, { targetType: "USER", targetId: "u1", reason: "SPAM" }));
    expect(error).toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(createReportRecord).not.toHaveBeenCalled();
  });

  it("answers 409 ALREADY_REPORTED when the user already reported the target (US-12 AC3)", async () => {
    findReport.mockResolvedValue(record());
    const error = await failure(createReport(USER, { targetType: "ACTIVITY", targetId: "act1", reason: "UNSAFE" }));
    expect(error).toMatchObject({ status: 409, code: "ALREADY_REPORTED" });
    expect(createReportRecord).not.toHaveBeenCalled();
  });

  it("answers 409 ALREADY_REPORTED when the unique index rejects a racing insert (US-12 AC3)", async () => {
    createReportRecord.mockRejectedValue(Object.assign(new Error("Unique constraint failed"), { code: "P2002" }));
    const error = await failure(createReport(USER, { targetType: "ACTIVITY", targetId: "act1", reason: "SPAM" }));
    expect(error).toMatchObject({ status: 409, code: "ALREADY_REPORTED" });
  });

  it("lets other store errors propagate unchanged (security)", async () => {
    const boom = new Error("db down");
    createReportRecord.mockRejectedValue(boom);
    await expect(
      createReport(USER, { targetType: "ACTIVITY", targetId: "act1", reason: "SPAM" }),
    ).rejects.toBe(boom);
  });

  it("allows reporting a target that exists regardless of its state, such as a suspended user (US-12 AC1)", async () => {
    findTarget.mockResolvedValue({ id: "u9", ownerId: "u9" });
    const result = await createReport(USER, { targetType: "USER", targetId: "u9", reason: "HARASSMENT" });
    expect(result.targetId).toBe("u9");
  });
});
