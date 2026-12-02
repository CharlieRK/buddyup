import { HttpError } from "@/lib/api/http-error";
import {
  getJoinRequestStore,
  type ActivityForJoin,
  type ActivityStatus,
  type JoinRequestRecord,
  type JoinRequestTx,
  type JoinRequestStore,
  type MyActivityItem,
  type RequestStatus,
} from "@/lib/services/join-request-store";
import { MAX_PENDING_REQUESTS, MAX_SERIALIZATION_ATTEMPTS } from "@/lib/services/join-request-policy";
import { isSerializationFailure } from "@/lib/services/serializable";
import type { CreateJoinRequestInput } from "@/lib/validation/join-requests";

export type JoinRequestDto = {
  id: string;
  activityId: string;
  status: RequestStatus;
  message: string | null;
  createdAt: string;
};

export type ViewerJoinState =
  | "host"
  | "can-request"
  | "pending"
  | "approved"
  | "declined"
  | "full"
  | "closed";

type Actor = { id: string };

// Status transitions (PRD US-07/US-08, AGENTS.md, issue #10):
//   (none)    -> PENDING    the participant asks to join
//   PENDING   -> WITHDRAWN  the requester withdraws                     (implemented here)
//   WITHDRAWN -> PENDING    the requester asks again; the old row is reopened because of the
//                           unique (activityId, userId) constraint, after state and capacity are
//                           checked again
//   PENDING   -> APPROVED   the host approves (Serializable; flips the activity to FULL at capacity)
//   PENDING   -> DECLINED   the host declines (single compare-and-set); DECLINED is final, asking again is a duplicate
//   APPROVED  -> (none)     leaving an activity is a separate story; it cannot be withdrawn here
export const REQUEST_TRANSITIONS = {
  WITHDRAWN: { from: ["PENDING"], actor: "requester", implemented: true },
  APPROVED: { from: ["PENDING"], actor: "host", implemented: true },
  DECLINED: { from: ["PENDING"], actor: "host", implemented: true },
} as const satisfies Record<
  string,
  { from: readonly RequestStatus[]; actor: "requester" | "host"; implemented: boolean }
>;

type NextStatus = keyof typeof REQUEST_TRANSITIONS;

const READ_COMMITTED = { isolation: "ReadCommitted" } as const;
const SERIALIZABLE = { isolation: "Serializable" } as const;

// Runs a Serializable transaction, retrying a bounded number of times when Postgres reports a
// serialization conflict (P2034, or the pg adapter's TransactionWriteConflict; see serializable.ts).
// Each attempt re-reads everything, so it sees the winner's state.
async function runSerializable<T>(
  store: JoinRequestStore,
  fn: (tx: JoinRequestTx) => Promise<T>,
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await store.transaction(fn, SERIALIZABLE);
    } catch (error) {
      if (!isSerializationFailure(error)) throw error;
      if (attempt >= MAX_SERIALIZATION_ATTEMPTS) {
        throw new HttpError(409, "CONCURRENT_UPDATE", "Too many people are joining at once. Try again.");
      }
    }
  }
}

function toDto(record: JoinRequestRecord): JoinRequestDto {
  return {
    id: record.id,
    activityId: record.activityId,
    status: record.status,
    message: record.message,
    createdAt: record.createdAt.toISOString(),
  };
}

function duplicateRequest(): HttpError {
  return new HttpError(409, "DUPLICATE_REQUEST", "You already asked to join this activity.");
}

// Prisma reports a unique-constraint violation with code "P2002". Matching on the code keeps this
// service free of the generated client.
function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function isClosed(activity: ActivityForJoin): boolean {
  return activity.status === "CANCELLED" || activity.status === "COMPLETED";
}

// Capacity (PRD): the host counts as the first member, so spots taken = 1 + approved requests.
function isFull(activity: ActivityForJoin): boolean {
  return activity.status === "FULL" || 1 + activity.approvedCount >= activity.capacity;
}

function normalizeMessage(message: string | undefined): string | null {
  const trimmed = message?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

export async function requestToJoin(
  user: Actor,
  activityId: string,
  input: CreateJoinRequestInput,
  store: JoinRequestStore = getJoinRequestStore(),
): Promise<JoinRequestDto> {
  // The requester is always the session user (the argument), never anything from `input`.
  const message = normalizeMessage(input.message);

  try {
    return await runSerializable(store, async (tx: JoinRequestTx) => {
      const activity = await tx.getActivityForJoin(activityId);
      if (!activity) throw new HttpError(404, "NOT_FOUND", "That activity doesn't exist.");
      if (activity.hostId === user.id) {
        throw new HttpError(403, "FORBIDDEN", "You can't request to join your own activity.");
      }

      const existing = await tx.findRequest(activity.id, user.id);
      // A withdrawn request is no longer active and may be reopened; every other status is a
      // duplicate (DECLINED is final).
      if (existing && existing.status !== "WITHDRAWN") throw duplicateRequest();

      // TODO(#10): an OPEN activity whose startTime has passed still accepts requests through the
      // API (Explore hides it; nothing sets COMPLETED yet). #10's criteria only require refusing
      // own, full and cancelled activities, so the rule waits for whoever adds "complete".
      if (isClosed(activity)) throw new HttpError(409, "INVALID_STATE", "This activity is closed.");
      if (isFull(activity)) throw new HttpError(409, "ACTIVITY_FULL", "This activity is full.");

      // Counted in the same Serializable transaction as the write below, so two simultaneous
      // requests cannot both take the last slot.
      if ((await tx.countPendingRequests(user.id)) >= MAX_PENDING_REQUESTS) {
        throw new HttpError(
          409,
          "PENDING_LIMIT",
          `You have ${MAX_PENDING_REQUESTS} pending requests. Withdraw one before asking to join another.`,
        );
      }

      if (existing) {
        const reopened = await tx.reopenWithdrawnRequest(existing.id, message);
        // Null means another call changed the row first.
        if (!reopened) throw duplicateRequest();
        return toDto(reopened);
      }
      return toDto(await tx.createRequest({ activityId: activity.id, userId: user.id, message }));
    });
  } catch (error) {
    // Two simultaneous requests can both pass the check above; the unique index decides.
    if (isUniqueConstraintError(error)) throw duplicateRequest();
    throw error;
  }
}

export type ActivityCapacityDto = {
  id: string;
  capacity: number;
  // Host plus approved requests, AFTER the change. Clients show these server numbers, never their
  // own arithmetic, so a stale page cannot display a wrong capacity.
  spotsTaken: number;
  status: ActivityStatus;
};

export type DecisionDto = JoinRequestDto & { activity: ActivityCapacityDto };

function forbidden(): HttpError {
  return new HttpError(403, "FORBIDDEN", "You can't change this request.");
}

function invalidState(): HttpError {
  return new HttpError(409, "INVALID_STATE", "This request can't be changed anymore.");
}

// The single place where a request changes status. Authorization comes before the state check, so
// someone who may not touch the request learns nothing about its state.
export function changeRequestStatus(
  user: Actor,
  requestId: string,
  nextStatus: "WITHDRAWN",
  store?: JoinRequestStore,
): Promise<JoinRequestDto>;
export function changeRequestStatus(
  user: Actor,
  requestId: string,
  nextStatus: "APPROVED" | "DECLINED",
  store?: JoinRequestStore,
): Promise<DecisionDto>;
export function changeRequestStatus(
  user: Actor,
  requestId: string,
  nextStatus: NextStatus,
  store?: JoinRequestStore,
): Promise<JoinRequestDto | DecisionDto>;
export async function changeRequestStatus(
  user: Actor,
  requestId: string,
  nextStatus: NextStatus,
  store: JoinRequestStore = getJoinRequestStore(),
): Promise<JoinRequestDto | DecisionDto> {
  if (nextStatus === "APPROVED") {
    return runSerializable(store, (tx) => approve(tx, user, requestId));
  }
  return store.transaction(async (tx) => {
    const request = await tx.findRequestWithActivity(requestId);
    if (!request) throw new HttpError(404, "NOT_FOUND", "That request doesn't exist.");

    const rule = REQUEST_TRANSITIONS[nextStatus];
    const allowed = rule.actor === "requester" ? request.userId === user.id : request.activity.hostId === user.id;
    if (!allowed) throw forbidden();

    const from = request.status;
    if (!(rule.from as readonly RequestStatus[]).includes(from)) throw invalidState();

    // Compare-and-set: succeeds only if the row still has the status we just read.
    const updated = await tx.transitionRequest(requestId, from, nextStatus);
    if (!updated) throw invalidState();
    if (nextStatus === "WITHDRAWN") return toDto(updated);

    // Decline: report the activity's capacity as it is now (unchanged by a decline).
    const activity = await tx.getActivityForJoin(request.activity.id);
    if (!activity) throw new HttpError(404, "NOT_FOUND", "That activity doesn't exist.");
    return { ...toDto(updated), activity: capacityOf(activity, 0) };
  }, READ_COMMITTED);
}

function capacityOf(activity: ActivityForJoin, added: number, status = activity.status): ActivityCapacityDto {
  return { id: activity.id, capacity: activity.capacity, spotsTaken: 1 + activity.approvedCount + added, status };
}

// Runs inside a Serializable transaction (runSerializable). Everything that can fail throws, so the
// database rolls the whole approval back; nothing here is committed half-way.
async function approve(tx: JoinRequestTx, user: Actor, requestId: string): Promise<DecisionDto> {
  const request = await tx.findRequestWithActivity(requestId);
  if (!request) throw new HttpError(404, "NOT_FOUND", "That request doesn't exist.");
  if (request.activity.hostId !== user.id) throw forbidden();
  if (request.status !== "PENDING") throw invalidState();

  // Re-read inside this transaction: the capacity decision must see the same snapshot as the write.
  const activity = await tx.getActivityForJoin(request.activity.id);
  if (!activity) throw new HttpError(404, "NOT_FOUND", "That activity doesn't exist.");
  if (isClosed(activity)) throw invalidState();
  if (isFull(activity)) throw new HttpError(409, "ACTIVITY_FULL", "This activity is full.");

  const updated = await tx.transitionRequest(requestId, "PENDING", "APPROVED");
  if (!updated) throw invalidState();

  const result = capacityOf(activity, 1);
  if (result.spotsTaken >= activity.capacity) {
    // A false answer means the activity changed under us (e.g. cancelled): refuse and roll back.
    if (!(await tx.markActivityFull(activity.id))) throw invalidState();
    result.status = "FULL";
  }
  return { ...toDto(updated), activity: result };
}

export type HostRequestDto = {
  id: string;
  message: string | null;
  createdAt: string;
  requester: { id: string; name: string; major: string | null; gradYear: number | null; interests: string[] };
};

export type HostRequestsView = {
  activity: { id: string; title: string; capacity: number; status: ActivityStatus; spotsTaken: number; spotsLeft: number };
  requests: HostRequestDto[];
};

// Pending requests for the host of one activity. The mapping is explicit so a store that returns
// extra columns (email, passwordHash) can never leak them.
export async function listRequestsForHost(
  user: Actor,
  activityId: string,
  store: JoinRequestStore = getJoinRequestStore(),
): Promise<HostRequestsView> {
  return store.transaction(async (tx) => {
    const activity = await tx.getActivityForJoin(activityId);
    if (!activity) throw new HttpError(404, "NOT_FOUND", "That activity doesn't exist.");
    if (activity.hostId !== user.id) throw new HttpError(403, "FORBIDDEN", "Only the host can manage requests.");

    const items = await tx.listPendingForActivity(activity.id);
    const spotsTaken = 1 + activity.approvedCount;
    return {
      activity: {
        id: activity.id,
        title: activity.title,
        capacity: activity.capacity,
        status: activity.status,
        spotsTaken,
        spotsLeft: Math.max(0, activity.capacity - spotsTaken),
      },
      requests: [...items]
        .sort((x, y) => x.createdAt.getTime() - y.createdAt.getTime())
        .map((item) => ({
          id: item.id,
          message: item.message,
          createdAt: item.createdAt.toISOString(),
          requester: {
            id: item.requester.id,
            name: item.requester.name,
            major: item.requester.major,
            gradYear: item.requester.gradYear,
            interests: [...item.requester.interests],
          },
        })),
    };
  }, READ_COMMITTED);
}

export function withdrawRequest(
  user: Actor,
  requestId: string,
  store?: JoinRequestStore,
): Promise<JoinRequestDto> {
  return changeRequestStatus(user, requestId, "WITHDRAWN", store);
}

export async function listMyRequests(
  user: Actor,
  store: JoinRequestStore = getJoinRequestStore(),
): Promise<{ joined: MyActivityItem[]; requested: MyActivityItem[] }> {
  const items = await store.listForUser(user.id);
  // Defence in depth: even if the store returned someone else's rows, they are dropped here.
  const own = items
    .filter((item) => item.request.userId === user.id)
    .sort((a, b) => a.activity.startTime.getTime() - b.activity.startTime.getTime());
  return {
    joined: own.filter((item) => item.request.status === "APPROVED"),
    requested: own.filter((item) => item.request.status === "PENDING"),
  };
}

// For the activity detail page: which button to show. Computed on the server from the session
// user and the database; the client never supplies it.
export async function getViewerJoinState(
  user: Actor,
  activityId: string,
  store: JoinRequestStore = getJoinRequestStore(),
): Promise<{ viewerState: ViewerJoinState; requestId?: string }> {
  return store.transaction(async (tx) => {
    const activity = await tx.getActivityForJoin(activityId);
    if (!activity) throw new HttpError(404, "NOT_FOUND", "That activity doesn't exist.");
    if (activity.hostId === user.id) return { viewerState: "host" as const };

    const existing = await tx.findRequest(activity.id, user.id);
    if (existing?.status === "PENDING") return { viewerState: "pending" as const, requestId: existing.id };
    if (existing?.status === "APPROVED") return { viewerState: "approved" as const };
    if (existing?.status === "DECLINED") return { viewerState: "declined" as const };

    if (isClosed(activity)) return { viewerState: "closed" as const };
    if (isFull(activity)) return { viewerState: "full" as const };
    return { viewerState: "can-request" as const };
  }, READ_COMMITTED);
}
