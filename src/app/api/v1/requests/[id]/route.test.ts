// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import type {
  JoinRequestRecord,
  JoinRequestStore,
  JoinRequestTx,
  JoinRequestWithActivity,
} from "@/lib/services/join-request-store";
import { PATCH } from "@/app/api/v1/requests/[id]/route";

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
const CREATED_AT = new Date("2026-12-01T15:00:00.000Z");

function stored(status: JoinRequestRecord["status"] = "PENDING"): JoinRequestWithActivity {
  return {
    id: "r1",
    activityId: "act1",
    userId: "u1",
    message: "hi",
    status,
    createdAt: CREATED_AT,
    activity: { id: "act1", hostId: "host1", status: "OPEN" },
  };
}

function patch(payload: unknown, raw?: string) {
  return PATCH(
    new Request("http://localhost/api/v1/requests/r1", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: raw ?? JSON.stringify(payload),
    }),
    { params: Promise.resolve({ id: "r1" }) },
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
  findRequestWithActivity.mockResolvedValue(stored());
  transitionRequest.mockImplementation(
    async (id, _from, to): Promise<JoinRequestRecord> => ({
      id,
      activityId: "act1",
      userId: "u1",
      message: "hi",
      status: to,
      createdAt: CREATED_AT,
    }),
  );
});

describe("PATCH /api/v1/requests/[id]", () => {
  it("returns 401 when not signed in", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const response = await patch({ status: "WITHDRAWN" });
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
    expect(transitionRequest).not.toHaveBeenCalled();
  });

  it("checks auth before parsing: a signed-out request with a malformed body is still 401 (security)", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const response = await patch(undefined, "{not json");
    expect(response.status).toBe(401);
  });

  it("lets the requester withdraw a PENDING request and answers 200 (US-07 AC4)", async () => {
    const response = await patch({ status: "WITHDRAWN" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: {
        id: "r1",
        activityId: "act1",
        status: "WITHDRAWN",
        message: "hi",
        createdAt: "2026-12-01T15:00:00.000Z",
      },
    });
    expect(transitionRequest).toHaveBeenCalledWith("r1", "PENDING", "WITHDRAWN");
  });

  it("answers 400 VALIDATION_ERROR for malformed JSON (US-07 AC4)", async () => {
    const response = await patch(undefined, "{not json");
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
  });

  it("answers 400 VALIDATION_ERROR for an unknown status (US-07 AC4)", async () => {
    const response = await patch({ status: "bogus" });
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
    expect(transitionRequest).not.toHaveBeenCalled();
  });

  it("answers 400 VALIDATION_ERROR for a missing status (US-07 AC4)", async () => {
    const response = await patch({});
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
  });

  // Approving and declining are the host's actions (#11); the signed-in requester is refused.
  it.each(["APPROVED", "DECLINED"])("answers 403 FORBIDDEN when the requester sends status %s (US-07 AC4)", async (status) => {
    const response = await patch({ status });
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
    expect(transitionRequest).not.toHaveBeenCalled();
  });

  it("answers 403 and writes nothing for another user's request (ownership)", async () => {
    requireUser.mockResolvedValue({ ...SESSION_USER, id: "stranger" });
    const response = await patch({ status: "WITHDRAWN" });
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
    expect(transitionRequest).not.toHaveBeenCalled();
  });

  it("answers 403 when the host tries to withdraw someone else's request (ownership)", async () => {
    requireUser.mockResolvedValue({ ...SESSION_USER, id: "host1" });
    const response = await patch({ status: "WITHDRAWN" });
    expect(response.status).toBe(403);
    expect(transitionRequest).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown request (US-07 AC4)", async () => {
    findRequestWithActivity.mockResolvedValue(null);
    const response = await patch({ status: "WITHDRAWN" });
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
  });

  it.each(["APPROVED", "DECLINED", "WITHDRAWN"] as const)(
    "answers 409 INVALID_STATE when withdrawing a %s request (US-07 AC4)",
    async (status) => {
      findRequestWithActivity.mockResolvedValue(stored(status));
      const response = await patch({ status: "WITHDRAWN" });
      expect(response.status).toBe(409);
      expect((await response.json()).error.code).toBe("INVALID_STATE");
      expect(transitionRequest).not.toHaveBeenCalled();
    },
  );

  it("answers 409 INVALID_STATE when someone changed the request first (concurrency)", async () => {
    transitionRequest.mockResolvedValue(null);
    const response = await patch({ status: "WITHDRAWN" });
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("INVALID_STATE");
  });

  it("ignores extra keys such as userId in the body (security)", async () => {
    const response = await patch({ status: "WITHDRAWN", userId: "evil", message: "changed" });
    expect(response.status).toBe(200);
    expect(transitionRequest).toHaveBeenCalledWith("r1", "PENDING", "WITHDRAWN");
    expect((await response.json()).data.message).toBe("hi");
  });
});
