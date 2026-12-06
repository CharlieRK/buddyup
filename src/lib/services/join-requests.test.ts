// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import type {
  ActivityForJoin,
  JoinRequestRecord,
  JoinRequestStore,
  JoinRequestTx,
  JoinRequestWithActivity,
  TransactionOptions,
} from "@/lib/services/join-request-store";
import {
  REQUEST_TRANSITIONS,
  changeRequestStatus,
  getViewerJoinState,
  requestToJoin,
  withdrawRequest,
} from "@/lib/services/join-requests";
import type { CreateJoinRequestInput } from "@/lib/validation/join-requests";

const USER = { id: "u1" };
const CREATED_AT = new Date("2026-12-01T15:00:00.000Z");

const activity: ActivityForJoin = {
  id: "act1",
  hostId: "host1",
  hostName: "Hana",
  title: "Pickup soccer",
  capacity: 4,
  status: "OPEN",
  approvedCount: 0,
};

function record(overrides: Partial<JoinRequestRecord> = {}): JoinRequestRecord {
  return {
    id: "r1",
    activityId: "act1",
    userId: "u1",
    message: null,
    status: "PENDING",
    createdAt: CREATED_AT,
    ...overrides,
  };
}

function withActivity(
  overrides: Partial<JoinRequestRecord> = {},
  act: Partial<JoinRequestWithActivity["activity"]> = {},
): JoinRequestWithActivity {
  return {
    ...record(overrides),
    activity: { id: "act1", hostId: "host1", status: "OPEN", ...act },
  };
}

const getActivityForJoin = vi.fn<JoinRequestTx["getActivityForJoin"]>();
const findRequest = vi.fn<JoinRequestTx["findRequest"]>();
const findRequestWithActivity = vi.fn<JoinRequestTx["findRequestWithActivity"]>();
const createRequest = vi.fn<JoinRequestTx["createRequest"]>();
const reopenWithdrawnRequest = vi.fn<JoinRequestTx["reopenWithdrawnRequest"]>();
const transitionRequest = vi.fn<JoinRequestTx["transitionRequest"]>();
const countPendingRequests = vi.fn<JoinRequestTx["countPendingRequests"]>(async () => 0);
const listForUser = vi.fn<JoinRequestStore["listForUser"]>();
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
let transactionOptions: TransactionOptions[] = [];
const store: JoinRequestStore = {
  transaction: (fn, options) => {
    transactionOptions.push(options);
    return fn(tx);
  },
  listForUser,
};

beforeEach(() => {
  for (const mock of [
    getActivityForJoin,
    findRequest,
    findRequestWithActivity,
    createRequest,
    reopenWithdrawnRequest,
    transitionRequest,
    listForUser,
  ]) {
    mock.mockReset();
  }
  transactionOptions = [];
  getActivityForJoin.mockResolvedValue(activity);
  findRequest.mockResolvedValue(null);
  findRequestWithActivity.mockResolvedValue(withActivity());
  createRequest.mockImplementation(async (data) =>
    record({ activityId: data.activityId, userId: data.userId, message: data.message }),
  );
  reopenWithdrawnRequest.mockImplementation(async (id, message) =>
    record({ id, message, status: "PENDING" }),
  );
  transitionRequest.mockImplementation(async (id, _from, to) => record({ id, status: to }));
});

async function catchError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

function expectHttpError(error: unknown, status: number, code: string) {
  expect(error).toBeInstanceOf(HttpError);
  expect(error).toMatchObject({ status, code });
}

describe("requestToJoin", () => {
  it("creates a PENDING request and returns it as a DTO with an ISO date (US-07 AC1)", async () => {
    const dto = await requestToJoin(USER, "act1", {}, store);
    expect(dto).toEqual({
      id: "r1",
      activityId: "act1",
      status: "PENDING",
      message: null,
      createdAt: "2026-12-01T15:00:00.000Z",
    });
    expect(createRequest).toHaveBeenCalledWith({ activityId: "act1", userId: "u1", message: null });
  });

  it("stores the optional message trimmed (US-07 AC1)", async () => {
    const dto = await requestToJoin(USER, "act1", { message: "  Can I join?  " }, store);
    expect(createRequest).toHaveBeenCalledWith({
      activityId: "act1",
      userId: "u1",
      message: "Can I join?",
    });
    expect(dto.message).toBe("Can I join?");
  });

  it("stores null for an empty or whitespace-only message (US-07 AC1)", async () => {
    await requestToJoin(USER, "act1", { message: "   " }, store);
    await requestToJoin(USER, "act1", { message: "" }, store);
    expect(createRequest.mock.calls.map(([data]) => data.message)).toEqual([null, null]);
  });

  // Contract change (#10 hardening): creating or reopening a request reads the pending count and then
  // writes, so it runs Serializable (see join-requests.hardening.test.ts). Withdrawal stays ReadCommitted.
  it("runs everything in one transaction with Serializable isolation (concurrency)", async () => {
    await requestToJoin(USER, "act1", {}, store);
    expect(transactionOptions).toEqual([{ isolation: "Serializable" }]);
  });

  it("answers 404 NOT_FOUND for an unknown activity (US-07 AC1)", async () => {
    getActivityForJoin.mockResolvedValue(null);
    expectHttpError(await catchError(requestToJoin(USER, "nope", {}, store)), 404, "NOT_FOUND");
    expect(createRequest).not.toHaveBeenCalled();
  });

  it("rejects the host requesting their own activity with 403 FORBIDDEN (US-07 AC2)", async () => {
    const error = await catchError(requestToJoin({ id: "host1" }, "act1", {}, store));
    expectHttpError(error, 403, "FORBIDDEN");
    expect(createRequest).not.toHaveBeenCalled();
  });

  it("checks the host before the activity state (US-07 AC2)", async () => {
    getActivityForJoin.mockResolvedValue({ ...activity, status: "CANCELLED" });
    expectHttpError(await catchError(requestToJoin({ id: "host1" }, "act1", {}, store)), 403, "FORBIDDEN");
  });

  it("rejects a FULL activity with 409 ACTIVITY_FULL (US-07 AC2)", async () => {
    getActivityForJoin.mockResolvedValue({ ...activity, status: "FULL" });
    expectHttpError(await catchError(requestToJoin(USER, "act1", {}, store)), 409, "ACTIVITY_FULL");
    expect(createRequest).not.toHaveBeenCalled();
  });

  it("treats status FULL as full even when the counts leave room (US-07 AC2)", async () => {
    getActivityForJoin.mockResolvedValue({ ...activity, status: "FULL", capacity: 10, approvedCount: 1 });
    expectHttpError(await catchError(requestToJoin(USER, "act1", {}, store)), 409, "ACTIVITY_FULL");
  });

  it.each([
    { capacity: 4, approvedCount: 2, full: false }, // taken 3 of 4
    { capacity: 4, approvedCount: 3, full: true }, // taken 4 of 4
    { capacity: 2, approvedCount: 1, full: true }, // taken 2 of 2
    { capacity: 2, approvedCount: 0, full: false }, // taken 1 of 2
  ])(
    "counts the host as a member: capacity $capacity with $approvedCount approved, full=$full (US-07 AC2)",
    async ({ capacity, approvedCount, full }) => {
      getActivityForJoin.mockResolvedValue({ ...activity, capacity, approvedCount });
      const result = await catchError(requestToJoin(USER, "act1", {}, store));
      if (full) expectHttpError(result, 409, "ACTIVITY_FULL");
      else expect(result).toBeUndefined();
    },
  );

  it("rejects a cancelled activity with 409 INVALID_STATE (US-07 AC2)", async () => {
    getActivityForJoin.mockResolvedValue({ ...activity, status: "CANCELLED" });
    expectHttpError(await catchError(requestToJoin(USER, "act1", {}, store)), 409, "INVALID_STATE");
    expect(createRequest).not.toHaveBeenCalled();
  });

  it("rejects a completed activity with 409 INVALID_STATE (US-07 AC2)", async () => {
    getActivityForJoin.mockResolvedValue({ ...activity, status: "COMPLETED" });
    expectHttpError(await catchError(requestToJoin(USER, "act1", {}, store)), 409, "INVALID_STATE");
  });

  it("reports a closed activity as INVALID_STATE before it reports it full (US-07 AC2)", async () => {
    getActivityForJoin.mockResolvedValue({ ...activity, status: "CANCELLED", capacity: 2, approvedCount: 1 });
    expectHttpError(await catchError(requestToJoin(USER, "act1", {}, store)), 409, "INVALID_STATE");
  });

  it.each(["PENDING", "APPROVED", "DECLINED"] as const)(
    "rejects a second request when the existing one is %s with 409 DUPLICATE_REQUEST (US-07 AC3)",
    async (status) => {
      findRequest.mockResolvedValue(record({ status }));
      expectHttpError(await catchError(requestToJoin(USER, "act1", {}, store)), 409, "DUPLICATE_REQUEST");
      expect(createRequest).not.toHaveBeenCalled();
      expect(reopenWithdrawnRequest).not.toHaveBeenCalled();
    },
  );

  it("reports a duplicate before a closed activity (US-07 AC3)", async () => {
    findRequest.mockResolvedValue(record({ status: "PENDING" }));
    getActivityForJoin.mockResolvedValue({ ...activity, status: "CANCELLED" });
    expectHttpError(await catchError(requestToJoin(USER, "act1", {}, store)), 409, "DUPLICATE_REQUEST");
  });

  it("looks up the existing request by activity and session user (US-07 AC3)", async () => {
    await requestToJoin(USER, "act1", {}, store);
    expect(findRequest).toHaveBeenCalledWith("act1", "u1");
  });

  it("reopens a WITHDRAWN request instead of inserting a new row (US-07 AC3)", async () => {
    findRequest.mockResolvedValue(record({ id: "r9", status: "WITHDRAWN" }));
    const dto = await requestToJoin(USER, "act1", { message: " back again " }, store);
    expect(reopenWithdrawnRequest).toHaveBeenCalledWith("r9", "back again");
    expect(createRequest).not.toHaveBeenCalled();
    expect(dto).toMatchObject({ id: "r9", status: "PENDING", message: "back again" });
  });

  it("re-checks a closed activity when reopening a WITHDRAWN request (US-07 AC2)", async () => {
    findRequest.mockResolvedValue(record({ status: "WITHDRAWN" }));
    getActivityForJoin.mockResolvedValue({ ...activity, status: "CANCELLED" });
    expectHttpError(await catchError(requestToJoin(USER, "act1", {}, store)), 409, "INVALID_STATE");
    expect(reopenWithdrawnRequest).not.toHaveBeenCalled();
  });

  it("re-checks capacity when reopening a WITHDRAWN request (US-07 AC2)", async () => {
    findRequest.mockResolvedValue(record({ status: "WITHDRAWN" }));
    getActivityForJoin.mockResolvedValue({ ...activity, capacity: 4, approvedCount: 3 });
    expectHttpError(await catchError(requestToJoin(USER, "act1", {}, store)), 409, "ACTIVITY_FULL");
    expect(reopenWithdrawnRequest).not.toHaveBeenCalled();
  });

  it("answers DUPLICATE_REQUEST when the reopen lost a race (concurrency)", async () => {
    findRequest.mockResolvedValue(record({ status: "WITHDRAWN" }));
    reopenWithdrawnRequest.mockResolvedValue(null);
    expectHttpError(await catchError(requestToJoin(USER, "act1", {}, store)), 409, "DUPLICATE_REQUEST");
  });

  it("maps a unique-constraint race (P2002) from createRequest to DUPLICATE_REQUEST (concurrency)", async () => {
    createRequest.mockRejectedValue(Object.assign(new Error("x"), { code: "P2002" }));
    expectHttpError(await catchError(requestToJoin(USER, "act1", {}, store)), 409, "DUPLICATE_REQUEST");
  });

  it("maps a P2002 that surfaces from store.transaction to DUPLICATE_REQUEST (concurrency)", async () => {
    const failing: JoinRequestStore = {
      transaction: () => Promise.reject(Object.assign(new Error("commit failed"), { code: "P2002" })),
      listForUser,
    };
    expectHttpError(await catchError(requestToJoin(USER, "act1", {}, failing)), 409, "DUPLICATE_REQUEST");
  });

  it("rethrows unexpected store errors unchanged (security)", async () => {
    const boom = new Error("db down");
    createRequest.mockRejectedValue(boom);
    expect(await catchError(requestToJoin(USER, "act1", {}, store))).toBe(boom);
  });

  it("uses the session user's id, never one from the input (security)", async () => {
    const polluted = { message: "hi", userId: "evil", status: "APPROVED" } as CreateJoinRequestInput;
    await requestToJoin(USER, "act1", polluted, store);
    expect(findRequest).toHaveBeenCalledWith("act1", "u1");
    expect(createRequest).toHaveBeenCalledWith({ activityId: "act1", userId: "u1", message: "hi" });
  });
});

describe("REQUEST_TRANSITIONS", () => {
  it("documents who may move a request from which state (US-07 AC4)", () => {
    expect(REQUEST_TRANSITIONS.WITHDRAWN).toEqual({ from: ["PENDING"], actor: "requester", implemented: true });
    expect(REQUEST_TRANSITIONS.APPROVED).toEqual({ from: ["PENDING"], actor: "host", implemented: true });
    expect(REQUEST_TRANSITIONS.DECLINED).toEqual({ from: ["PENDING"], actor: "host", implemented: true });
  });
});

describe("changeRequestStatus / withdrawRequest", () => {
  it("lets the requester withdraw a PENDING request (US-07 AC4)", async () => {
    const dto = await withdrawRequest(USER, "r1", store);
    expect(transitionRequest).toHaveBeenCalledWith("r1", "PENDING", "WITHDRAWN");
    expect(dto).toEqual({
      id: "r1",
      activityId: "act1",
      status: "WITHDRAWN",
      message: null,
      createdAt: "2026-12-01T15:00:00.000Z",
    });
  });

  it("changeRequestStatus with WITHDRAWN behaves like withdrawRequest (US-07 AC4)", async () => {
    const dto = await changeRequestStatus(USER, "r1", "WITHDRAWN", store);
    expect(dto.status).toBe("WITHDRAWN");
    expect(transitionRequest).toHaveBeenCalledWith("r1", "PENDING", "WITHDRAWN");
  });

  it("runs in one transaction with ReadCommitted isolation (concurrency)", async () => {
    await withdrawRequest(USER, "r1", store);
    expect(transactionOptions).toEqual([{ isolation: "ReadCommitted" }]);
  });

  it("answers 404 NOT_FOUND for an unknown request (US-07 AC4)", async () => {
    findRequestWithActivity.mockResolvedValue(null);
    expectHttpError(await catchError(withdrawRequest(USER, "nope", store)), 404, "NOT_FOUND");
    expect(transitionRequest).not.toHaveBeenCalled();
  });

  it("refuses another user withdrawing the request with 403 and writes nothing (ownership)", async () => {
    const error = await catchError(withdrawRequest({ id: "stranger" }, "r1", store));
    expectHttpError(error, 403, "FORBIDDEN");
    expect(transitionRequest).not.toHaveBeenCalled();
  });

  it("refuses the host withdrawing someone else's request (ownership)", async () => {
    const error = await catchError(withdrawRequest({ id: "host1" }, "r1", store));
    expectHttpError(error, 403, "FORBIDDEN");
    expect(transitionRequest).not.toHaveBeenCalled();
  });

  it("checks ownership before the state so a stranger learns nothing (security)", async () => {
    findRequestWithActivity.mockResolvedValue(withActivity({ status: "APPROVED" }));
    expectHttpError(await catchError(withdrawRequest({ id: "stranger" }, "r1", store)), 403, "FORBIDDEN");
  });

  it.each(["APPROVED", "DECLINED", "WITHDRAWN"] as const)(
    "refuses to withdraw a %s request with 409 INVALID_STATE (US-07 AC4)",
    async (status) => {
      findRequestWithActivity.mockResolvedValue(withActivity({ status }));
      expectHttpError(await catchError(withdrawRequest(USER, "r1", store)), 409, "INVALID_STATE");
      expect(transitionRequest).not.toHaveBeenCalled();
    },
  );

  it("answers INVALID_STATE when someone changed the request first (concurrency)", async () => {
    transitionRequest.mockResolvedValue(null);
    expectHttpError(await catchError(withdrawRequest(USER, "r1", store)), 409, "INVALID_STATE");
  });

  // Approve and decline are the host's (#11); the requester is not the host and is refused.
  it.each(["APPROVED", "DECLINED"] as const)(
    "answers 403 FORBIDDEN when the requester tries %s and writes nothing (US-07 AC4)",
    async (next) => {
      expectHttpError(await catchError(changeRequestStatus(USER, "r1", next, store)), 403, "FORBIDDEN");
      expect(transitionRequest).not.toHaveBeenCalled();
    },
  );

  it("answers 404 for an unknown id before refusing APPROVED (US-07 AC4)", async () => {
    findRequestWithActivity.mockResolvedValue(null);
    expectHttpError(await catchError(changeRequestStatus(USER, "nope", "APPROVED", store)), 404, "NOT_FOUND");
  });
});

describe("getViewerJoinState", () => {
  it("answers 404 NOT_FOUND for an unknown activity (US-07 AC1)", async () => {
    getActivityForJoin.mockResolvedValue(null);
    expectHttpError(await catchError(getViewerJoinState(USER, "nope", store)), 404, "NOT_FOUND");
  });

  it("says host for the host of the activity (US-07 AC2)", async () => {
    expect(await getViewerJoinState({ id: "host1" }, "act1", store)).toEqual({ viewerState: "host" });
  });

  it("says can-request for an open activity with no request (US-07 AC1)", async () => {
    expect(await getViewerJoinState(USER, "act1", store)).toEqual({ viewerState: "can-request" });
    expect(findRequest).toHaveBeenCalledWith("act1", "u1");
  });

  it("says pending with the request id for a PENDING request (US-07 AC4)", async () => {
    findRequest.mockResolvedValue(record({ id: "r7", status: "PENDING" }));
    expect(await getViewerJoinState(USER, "act1", store)).toEqual({ viewerState: "pending", requestId: "r7" });
  });

  it("says approved for an APPROVED request (US-07 AC5)", async () => {
    findRequest.mockResolvedValue(record({ status: "APPROVED" }));
    expect(await getViewerJoinState(USER, "act1", store)).toMatchObject({ viewerState: "approved" });
  });

  it("says declined for a DECLINED request (US-07 AC3)", async () => {
    findRequest.mockResolvedValue(record({ status: "DECLINED" }));
    expect(await getViewerJoinState(USER, "act1", store)).toMatchObject({ viewerState: "declined" });
  });

  it("treats a WITHDRAWN request like no request (US-07 AC3)", async () => {
    findRequest.mockResolvedValue(record({ status: "WITHDRAWN" }));
    expect(await getViewerJoinState(USER, "act1", store)).toMatchObject({ viewerState: "can-request" });
  });

  it.each(["CANCELLED", "COMPLETED"] as const)("says closed for a %s activity (US-07 AC2)", async (status) => {
    getActivityForJoin.mockResolvedValue({ ...activity, status });
    expect(await getViewerJoinState(USER, "act1", store)).toMatchObject({ viewerState: "closed" });
  });

  it("says full for a FULL activity and for one with no spots left (US-07 AC2)", async () => {
    getActivityForJoin.mockResolvedValue({ ...activity, status: "FULL" });
    expect(await getViewerJoinState(USER, "act1", store)).toMatchObject({ viewerState: "full" });
    getActivityForJoin.mockResolvedValue({ ...activity, capacity: 2, approvedCount: 1 });
    expect(await getViewerJoinState(USER, "act1", store)).toMatchObject({ viewerState: "full" });
  });

  it("keeps showing the viewer's own pending request on a full activity (US-07 AC4)", async () => {
    getActivityForJoin.mockResolvedValue({ ...activity, status: "FULL" });
    findRequest.mockResolvedValue(record({ status: "PENDING" }));
    expect(await getViewerJoinState(USER, "act1", store)).toMatchObject({ viewerState: "pending" });
  });

  it("is computed from the session user only (security)", async () => {
    await getViewerJoinState(USER, "act1", store);
    expect(findRequest).toHaveBeenCalledTimes(1);
    expect(findRequest.mock.calls[0]).toEqual(["act1", "u1"]);
  });
});
