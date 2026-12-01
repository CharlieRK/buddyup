// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import type { ReportRecord, ReportStore } from "@/lib/services/report-store";
import * as routeModule from "@/app/api/v1/reports/route";

const { POST } = routeModule;

const requireUser = vi.fn<() => Promise<CurrentUser>>();
vi.mock("@/lib/auth/session", () => ({ requireUser: () => requireUser() }));

const findTarget = vi.fn<ReportStore["findTarget"]>();
const findReport = vi.fn<ReportStore["findReport"]>();
const createReport = vi.fn<ReportStore["createReport"]>();
const store: ReportStore = { findTarget, findReport, createReport };
vi.mock("@/lib/services/report-store", () => ({ getReportStore: () => store }));

const SESSION_USER: CurrentUser = { id: "u1", name: "Ada", email: "ada@northeastern.edu", role: "USER" };
const BODY = { targetType: "ACTIVITY", targetId: "act1", reason: "SPAM" };

function post(payload: unknown, raw?: string) {
  return POST(
    new Request("http://localhost/api/v1/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: raw ?? JSON.stringify(payload),
    }),
  );
}

beforeEach(() => {
  resetRateLimits();
  for (const mock of [requireUser, findTarget, findReport, createReport]) mock.mockReset();
  requireUser.mockResolvedValue(SESSION_USER);
  findTarget.mockResolvedValue({ id: "act1", ownerId: "host1" });
  findReport.mockResolvedValue(null);
  createReport.mockImplementation(
    async (data): Promise<ReportRecord> => ({
      id: "rep1",
      ...data,
      status: "OPEN",
      resolvedById: null,
      createdAt: new Date("2026-12-01T15:00:00.000Z"),
    }),
  );
});

describe("POST /api/v1/reports", () => {
  it("returns 401 when not signed in", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const response = await post(BODY);
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
    expect(findTarget).not.toHaveBeenCalled();
    expect(createReport).not.toHaveBeenCalled();
  });

  it("checks auth before reading the body: signed out with malformed JSON is 401 (security)", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const response = await post(undefined, "{not json");
    expect(response.status).toBe(401);
    expect(findTarget).not.toHaveBeenCalled();
  });

  it("creates an OPEN report and answers 201 with the report (US-12 AC2)", async () => {
    const response = await post({ ...BODY, details: "Posts ads" });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      data: {
        id: "rep1",
        targetType: "ACTIVITY",
        targetId: "act1",
        reason: "SPAM",
        status: "OPEN",
        createdAt: "2026-12-01T15:00:00.000Z",
      },
    });
    expect(createReport).toHaveBeenCalledWith({
      reporterId: "u1",
      targetType: "ACTIVITY",
      targetId: "act1",
      reason: "SPAM",
      details: "Posts ads",
    });
  });

  it("reports a user profile (US-12 AC1)", async () => {
    findTarget.mockResolvedValue({ id: "u9", ownerId: "u9" });
    const response = await post({ targetType: "USER", targetId: "u9", reason: "HARASSMENT" });
    expect(response.status).toBe(201);
    expect(findTarget).toHaveBeenCalledWith("USER", "u9");
  });

  it("never returns details, reporterId or email (security)", async () => {
    const response = await post({ ...BODY, details: "secret detail" });
    const text = await response.text();
    expect(text).not.toContain("secret detail");
    expect(text).not.toContain("reporterId");
    expect(text).not.toContain("ada@northeastern.edu");
  });

  it("ignores reporterId and status in the body and uses the session user (security)", async () => {
    const response = await post({ ...BODY, reporterId: "evil", status: "ACTIONED" });
    expect(response.status).toBe(201);
    expect(createReport.mock.calls[0]?.[0].reporterId).toBe("u1");
    expect((await response.json()).data.status).toBe("OPEN");
  });

  it("answers 400 VALIDATION_ERROR for malformed JSON (US-12 AC2)", async () => {
    const response = await post(undefined, "{not json");
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
  });

  it("answers 400 with a reason field error when no reason is given (US-12 AC2)", async () => {
    const response = await post({ targetType: "ACTIVITY", targetId: "act1" });
    const json = await response.json();
    expect(response.status).toBe(400);
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(json.error.fields.reason.length).toBeGreaterThan(0);
    expect(createReport).not.toHaveBeenCalled();
  });

  it("answers 400 for a reason outside the list (US-12 AC2)", async () => {
    const response = await post({ ...BODY, reason: "RUDE" });
    expect(response.status).toBe(400);
    expect((await response.json()).error.fields.reason.length).toBeGreaterThan(0);
  });

  it("answers 400 with a details field error for 501 characters (US-12 AC2)", async () => {
    const response = await post({ ...BODY, details: "a".repeat(501) });
    expect(response.status).toBe(400);
    expect((await response.json()).error.fields.details.length).toBeGreaterThan(0);
    expect(createReport).not.toHaveBeenCalled();
  });

  it("answers 400 for an unknown target type (US-12 AC1)", async () => {
    const response = await post({ ...BODY, targetType: "MESSAGE" });
    expect(response.status).toBe(400);
  });

  it("answers 404 NOT_FOUND for an unknown target (US-12 AC1)", async () => {
    findTarget.mockResolvedValue(null);
    const response = await post(BODY);
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
  });

  it("answers 404 for a malformed targetId without touching the store (security)", async () => {
    const response = await post({ ...BODY, targetId: "a b;" });
    expect(response.status).toBe(404);
    expect(findTarget).not.toHaveBeenCalled();
    expect(createReport).not.toHaveBeenCalled();
  });

  it("answers the same 404 body for a missing target and a malformed id (no id probing)", async () => {
    findTarget.mockResolvedValue(null);
    const missing = await (await post(BODY)).json();
    const malformed = await (await post({ ...BODY, targetId: "a b;" })).json();
    expect(malformed).toEqual(missing);
  });

  it("answers 403 FORBIDDEN when reporting your own activity (US-12 AC1)", async () => {
    findTarget.mockResolvedValue({ id: "act1", ownerId: "u1" });
    const response = await post(BODY);
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
  });

  it("answers 403 FORBIDDEN when reporting your own profile (US-12 AC1)", async () => {
    findTarget.mockResolvedValue({ id: "u1", ownerId: "u1" });
    const response = await post({ targetType: "USER", targetId: "u1", reason: "SPAM" });
    expect(response.status).toBe(403);
  });

  it("answers 409 ALREADY_REPORTED for a second report of the same target (US-12 AC3)", async () => {
    findReport.mockResolvedValue({
      id: "rep0",
      reporterId: "u1",
      targetType: "ACTIVITY",
      targetId: "act1",
      reason: "SPAM",
      details: null,
      status: "OPEN",
      resolvedById: null,
      createdAt: new Date("2026-12-01T14:00:00.000Z"),
    });
    const response = await post(BODY);
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("ALREADY_REPORTED");
  });

  it("answers 409 ALREADY_REPORTED when the unique index rejects a racing insert (US-12 AC3)", async () => {
    createReport.mockRejectedValue(Object.assign(new Error("Unique constraint failed"), { code: "P2002" }));
    const response = await post(BODY);
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("ALREADY_REPORTED");
  });

  it("answers 500 INTERNAL_ERROR without leaking the original error text (security)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    createReport.mockRejectedValue(new Error("postgres://secret@host exploded"));
    const response = await post(BODY);
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.code).toBe("INTERNAL_ERROR");
    expect(text).not.toContain("secret");
    expect(text).not.toContain("exploded");
  });

  it.each(["GET", "PATCH", "PUT", "DELETE"])("does not export %s (security)", (method) => {
    expect(routeModule).not.toHaveProperty(method);
  });
});
