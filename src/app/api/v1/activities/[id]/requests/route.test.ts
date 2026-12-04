// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import type {
  ActivityForJoin,
  JoinRequestRecord,
  JoinRequestStore,
  JoinRequestTx,
} from "@/lib/services/join-request-store";
import { POST } from "@/app/api/v1/activities/[id]/requests/route";

const requireUser = vi.fn<() => Promise<CurrentUser>>();
vi.mock("@/lib/auth/session", () => ({ requireUser: () => requireUser() }));

const getActivityForJoin = vi.fn<JoinRequestTx["getActivityForJoin"]>();
const findRequest = vi.fn<JoinRequestTx["findRequest"]>();
const findRequestWithActivity = vi.fn<JoinRequestTx["findRequestWithActivity"]>();
const createRequest = vi.fn<JoinRequestTx["createRequest"]>();
const reopenWithdrawnRequest = vi.fn<JoinRequestTx["reopenWithdrawnRequest"]>();
const transitionRequest = vi.fn<JoinRequestTx["transitionRequest"]>();
const countPendingRequests = vi.fn<JoinRequestTx["countPendingRequests"]>(async () => 0);
const tx: JoinRequestTx = {
  getActivityForJoin,
  findRequest,
  findRequestWithActivity,
  createRequest,
  reopenWithdrawnRequest,
  transitionRequest,
  countPendingRequests,
  markActivityFull: async () => false, // not used by join/withdraw tests (#11 has its own)
  listPendingForActivity: async () => [],
};
const store: JoinRequestStore = {
  transaction: (fn) => fn(tx),
  listForUser: async () => [],
};
vi.mock("@/lib/services/join-request-store", () => ({ getJoinRequestStore: () => store }));

const SESSION_USER: CurrentUser = { id: "u1", name: "Ada", email: "ada@northeastern.edu", role: "USER" };
const activity: ActivityForJoin = {
  id: "act1",
  hostId: "host1",
  hostName: "Hana",
  title: "Pickup soccer",
  capacity: 4,
  status: "OPEN",
  approvedCount: 0,
};

function post(payload: unknown, raw?: string) {
  return POST(
    new Request("http://localhost/api/v1/activities/act1/requests", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: raw ?? JSON.stringify(payload),
    }),
    { params: Promise.resolve({ id: "act1" }) },
  );
}

beforeEach(() => {
  // The routes now rate limit per user in memory; start every test with empty counters.
  resetRateLimits();
  for (const mock of [
    requireUser,
    getActivityForJoin,
    findRequest,
    findRequestWithActivity,
    createRequest,
    reopenWithdrawnRequest,
    transitionRequest,
  ]) {
    mock.mockReset();
  }
  requireUser.mockResolvedValue(SESSION_USER);
  getActivityForJoin.mockResolvedValue(activity);
  findRequest.mockResolvedValue(null);
  createRequest.mockImplementation(
    async (data): Promise<JoinRequestRecord> => ({
      id: "r1",
      activityId: data.activityId,
      userId: data.userId,
      message: data.message,
      status: "PENDING",
      createdAt: new Date("2026-12-01T15:00:00.000Z"),
    }),
  );
});

describe("POST /api/v1/activities/[id]/requests", () => {
  it("returns 401 when not signed in", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const response = await post({ message: "hi" });
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
    expect(createRequest).not.toHaveBeenCalled();
  });

  it("checks auth before parsing: a signed-out request with a malformed body is still 401 (security)", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const response = await post(undefined, "{not json");
    expect(response.status).toBe(401);
  });

  it("creates a PENDING request and answers 201 with the request (US-07 AC1)", async () => {
    const response = await post({ message: "Can I join?" });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      data: {
        id: "r1",
        activityId: "act1",
        status: "PENDING",
        message: "Can I join?",
        createdAt: "2026-12-01T15:00:00.000Z",
      },
    });
  });

  it("accepts an empty body object and stores no message (US-07 AC1)", async () => {
    const response = await post({});
    expect(response.status).toBe(201);
    expect(createRequest).toHaveBeenCalledWith({ activityId: "act1", userId: "u1", message: null });
  });

  it("answers 400 VALIDATION_ERROR for malformed JSON (US-07 AC1)", async () => {
    const response = await post(undefined, "{not json");
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects a 201-character message with 400 and a message field error (US-07 AC1)", async () => {
    const response = await post({ message: "a".repeat(201) });
    const json = await response.json();
    expect(response.status).toBe(400);
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(json.error.fields.message[0]).toBe("Use 200 characters or fewer.");
    expect(createRequest).not.toHaveBeenCalled();
  });

  it("rejects a non-string message with 400 (US-07 AC1)", async () => {
    const response = await post({ message: 42 });
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
  });

  it("ignores userId and status in the body and uses the session user (security)", async () => {
    const response = await post({ message: "hi", userId: "evil", status: "APPROVED" });
    expect(response.status).toBe(201);
    expect(createRequest).toHaveBeenCalledWith({ activityId: "act1", userId: "u1", message: "hi" });
    expect((await response.json()).data.status).toBe("PENDING");
  });

  it("answers 404 for an unknown activity (US-07 AC1)", async () => {
    getActivityForJoin.mockResolvedValue(null);
    const response = await post({});
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
  });

  it("answers 403 when the user is the host (US-07 AC2)", async () => {
    requireUser.mockResolvedValue({ ...SESSION_USER, id: "host1" });
    const response = await post({});
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
    expect(createRequest).not.toHaveBeenCalled();
  });

  it("answers 409 ACTIVITY_FULL for a full activity (US-07 AC2)", async () => {
    getActivityForJoin.mockResolvedValue({ ...activity, capacity: 4, approvedCount: 3 });
    const response = await post({});
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("ACTIVITY_FULL");
  });

  it("answers 409 INVALID_STATE for a cancelled activity (US-07 AC2)", async () => {
    getActivityForJoin.mockResolvedValue({ ...activity, status: "CANCELLED" });
    const response = await post({});
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("INVALID_STATE");
  });

  it("answers 409 DUPLICATE_REQUEST for a second request (US-07 AC3)", async () => {
    findRequest.mockResolvedValue({
      id: "r0",
      activityId: "act1",
      userId: "u1",
      message: null,
      status: "PENDING",
      createdAt: new Date("2026-12-01T14:00:00.000Z"),
    });
    const response = await post({});
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("DUPLICATE_REQUEST");
  });

  it("answers 409 DUPLICATE_REQUEST when the unique index rejects a racing insert (US-07 AC3)", async () => {
    createRequest.mockRejectedValue(Object.assign(new Error("Unique constraint failed"), { code: "P2002" }));
    const response = await post({});
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("DUPLICATE_REQUEST");
  });

  it("answers 500 INTERNAL_ERROR without leaking the original error text (security)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    createRequest.mockRejectedValue(new Error("postgres://secret@host exploded"));
    const response = await post({});
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.code).toBe("INTERNAL_ERROR");
    expect(text).not.toContain("secret");
    expect(text).not.toContain("exploded");
  });
});
