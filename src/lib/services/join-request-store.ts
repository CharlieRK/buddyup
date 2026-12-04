import type { PrismaClient } from "@/generated/prisma/client";
export type ActivityStatus = "OPEN" | "FULL" | "CANCELLED" | "COMPLETED";
export type RequestStatus = "PENDING" | "APPROVED" | "DECLINED" | "WITHDRAWN";

export type ActivityForJoin = {
  id: string;
  hostId: string;
  hostName: string;
  title: string;
  capacity: number;
  status: ActivityStatus;
  // Number of APPROVED requests. Spots taken = 1 (the host) + approvedCount.
  approvedCount: number;
};

export type JoinRequestRecord = {
  id: string;
  activityId: string;
  userId: string;
  message: string | null;
  status: RequestStatus;
  createdAt: Date;
};

export type JoinRequestWithActivity = JoinRequestRecord & {
  activity: { id: string; hostId: string; status: ActivityStatus };
};

export type MyActivityItem = {
  request: { id: string; userId: string; status: "PENDING" | "APPROVED" };
  activity: {
    id: string;
    title: string;
    category: string;
    startTime: Date;
    location: string;
    status: ActivityStatus;
    capacity: number;
    approvedCount: number;
    hostName: string;
  };
};

// What the host sees about a requester: a profile summary only. Never email or password hash.
export type HostRequestItem = {
  id: string;
  message: string | null;
  createdAt: Date;
  requester: {
    id: string;
    name: string;
    major: string | null;
    gradYear: number | null;
    interests: string[];
  };
};

export type TransactionOptions = {
  isolation: "ReadCommitted" | "RepeatableRead" | "Serializable";
};

// Everything the join/withdraw rules need from the database, inside one transaction.
//
// CONCURRENCY CONTRACT (the binding must keep these; a transaction alone is NOT enough):
// 1. Duplicate requests are stopped by the unique (activityId, userId) index. createRequest
//    must let the unique violation surface as an error with code "P2002"; the service maps it to
//    409 DUPLICATE_REQUEST. The read in findRequest is only a friendly early answer.
// 2. Status changes are compare-and-set. reopenWithdrawnRequest and transitionRequest are single
//    `UPDATE ... WHERE id = ? AND status = <expected>` statements (Prisma update with a status filter,
//    or updateMany) and return null when no row matched, which means someone else changed it first. Never "read, check,
//    then update by id only".
// 3. Isolation: these join/withdraw paths are safe under the Postgres default ReadCommitted
//    because every write is one conditional statement or one unique insert. APPROVING a request
//    (issue #11) is different: it reads a count across rows (approved requests) and then writes
//    one row. A conditional update on the request row does NOT protect that count: two approvals
//    of two different requests both pass `WHERE id = ? AND status = PENDING`, both read the same
//    approvedCount under ReadCommitted, and the activity ends up over capacity. Approval must run
//    with isolation "Serializable" and retry a bounded number of times on the serialization
//    failure (Prisma error P2034), answering 409 or 503 after the last attempt, and must flip the
//    activity to FULL in the same transaction. (A row lock on the activity would also work but
//    needs raw SQL, which this project does not allow.)
// 4. Creating or reopening a request (hardening of #10) ALSO runs Serializable with the same
//    bounded retry on P2034 (MAX_SERIALIZATION_ATTEMPTS, then 409 CONCURRENT_UPDATE). It reads the
//    activity (status, capacity, approved count) and the user's pending count and then writes, so
//    under ReadCommitted two simultaneous requests could both take the 20th slot, and a request
//    could be created for an activity that was cancelled a moment earlier. Serializable makes the
//    activity read, the pending count and the write one decision: a concurrent cancellation, an
//    approval that fills the last spot, or another request by the same user forces a retry that
//    sees the new state (INVALID_STATE, ACTIVITY_FULL or PENDING_LIMIT). Join/withdraw writes stay
//    single conditional statements, so withdrawal remains ReadCommitted.
//    THIS ONLY HOLDS IF EVERY OTHER WRITER IS SERIALIZABLE TOO: Postgres detects a conflict only
//    between Serializable transactions. Every writer of Activity.status or Activity.capacity
//    (cancel, edit, complete: #8/#9) and every approval (#11) must run Serializable with the same
//    bounded retry, otherwise a ReadCommitted cancel or edit can commit next to an insert and leave
//    a request on a cancelled activity or an approved count above capacity. Move the retry helper
//    (runSerializable in join-requests.ts) to a shared module when #11 or the activity code needs it.
//    Binding requirements: add `@@index([userId, status])` on JoinRequest in the migration (without
//    it Postgres falls back to coarse predicate locks and raises spurious P2034 under load); set
//    explicit `timeout` and `maxWait` in $transaction options and treat P2028 (closed or timed-out
//    transaction) as a retryable 409/503; check the Neon pooler mode supports interactive
//    transactions; add a REAL-database concurrency test (two parallel requests at 19 pending,
//    request vs cancel, request vs approving the last spot): the fakes cannot prove atomicity.
// 6. Host decisions (#11): APPROVE runs Serializable with the bounded P2034 retry (see 3), re-reads
//    the activity inside the transaction, moves the request PENDING -> APPROVED with
//    transitionRequest, and when the activity is then at capacity calls markActivityFull in the
//    SAME transaction. If markActivityFull returns false or throws, the callback throws and the
//    database rolls the approval back; a P2034 from it retries the whole transaction. DECLINE is a
//    single compare-and-set and stays ReadCommitted. These guarantees are real only on Postgres:
//    the fakes in the tests emulate rollback but cannot prove isolation (needs the real-database
//    test listed in 4).
// 5. Reopening keeps the original createdAt (do not set it in reopenWithdrawnRequest).
export type JoinRequestTx = {
  getActivityForJoin(activityId: string): Promise<ActivityForJoin | null>;
  findRequest(activityId: string, userId: string): Promise<JoinRequestRecord | null>;
  findRequestWithActivity(requestId: string): Promise<JoinRequestWithActivity | null>;
  createRequest(data: {
    activityId: string;
    userId: string;
    message: string | null;
  }): Promise<JoinRequestRecord>;
  // Number of this user's PENDING requests. Read inside the same Serializable transaction as the
  // insert or reopen that it guards.
  countPendingRequests(userId: string): Promise<number>;
  // Only a WITHDRAWN row is reopened ; null if nothing was updated.
  reopenWithdrawnRequest(requestId: string, message: string | null): Promise<JoinRequestRecord | null>;
  // UPDATE ... WHERE id = requestId AND status = from; null if nothing was updated.
  transitionRequest(
    requestId: string,
    from: RequestStatus,
    to: RequestStatus,
  ): Promise<JoinRequestRecord | null>;
  // UPDATE activity SET status = 'FULL' WHERE id = ? AND status = 'OPEN'; false if no row matched
  // (cancelled, completed or already full). Approval calls it inside the approving transaction and
  // throws when it returns false, so a half-finished approval is rolled back, never committed.
  markActivityFull(activityId: string): Promise<boolean>;
  // PENDING requests of one activity, oldest first, with the requester's profile summary. The
  // binding must select only the fields of HostRequestItem (never email or passwordHash).
  listPendingForActivity(activityId: string): Promise<HostRequestItem[]>;
};

export type JoinRequestStore = {
  transaction<T>(fn: (tx: JoinRequestTx) => Promise<T>, options: TransactionOptions): Promise<T>;
  // Only this user's PENDING and APPROVED requests, with the activity summary.
  listForUser(userId: string): Promise<MyActivityItem[]>;
};

// TODO(#1): bind this to the real database once `src/lib/db.ts` exists (Haoran, issue #1).
// Until then this FAILS CLOSED: no fake store and no in-memory requests exist, so the routes
// answer with a generic 500 and My activities shows its error state.
//
// Replace the body of getJoinRequestStore() with (needs `export const db` = PrismaClient in
// lib/db.ts; the binding lives in this file because only it knows these types):
//
//   import { db } from "@/lib/db";
//   import type { Prisma } from "@/generated/prisma/client";
//
//   const approvedCount = {
//     _count: { select: { joinRequests: { where: { status: "APPROVED" as const } } } },
//   };
//
//   function isRecordNotFound(error: unknown): boolean {
//     return typeof error === "object" && error !== null && "code" in error && error.code === "P2025";
//   }
//
//   function makeTx(client: Prisma.TransactionClient): JoinRequestTx {
//     return {
//       getActivityForJoin: async (activityId) => {
//         const a = await client.activity.findUnique({
//           where: { id: activityId },
//           select: {
//             id: true, hostId: true, title: true, capacity: true, status: true,
//             host: { select: { name: true } }, ...approvedCount,
//           },
//         });
//         return a && {
//           id: a.id, hostId: a.hostId, hostName: a.host.name, title: a.title,
//           capacity: a.capacity, status: a.status, approvedCount: a._count.joinRequests,
//         };
//       },
//       findRequest: (activityId, userId) =>
//         client.joinRequest.findUnique({ where: { activityId_userId: { activityId, userId } } }),
//       findRequestWithActivity: (requestId) =>
//         client.joinRequest.findUnique({
//           where: { id: requestId },
//           include: { activity: { select: { id: true, hostId: true, status: true } } },
//         }),
//       countPendingRequests: (userId) =>
//         client.joinRequest.count({ where: { userId, status: "PENDING" } }),
//       createRequest: (data) => client.joinRequest.create({ data }), // P2002 propagates
//       // update() with a non-unique filter is a single atomic UPDATE ... WHERE id AND status;
//       // when no row matches Prisma throws P2025, which means "someone else changed it first".
//       reopenWithdrawnRequest: async (requestId, message) => {
//         try {
//           return await client.joinRequest.update({
//             where: { id: requestId, status: "WITHDRAWN" },
//             data: { status: "PENDING", message, createdAt: new Date() },
//           });
//         } catch (error) {
//           if (isRecordNotFound(error)) return null;
//           throw error;
//         }
//       },
//       // Host decisions (#11). updateMany is one UPDATE ... WHERE id AND status = 'OPEN'.
//       markActivityFull: async (activityId) =>
//         (await client.activity.updateMany({
//           where: { id: activityId, status: "OPEN" },
//           data: { status: "FULL" },
//         })).count === 1,
//       // Explicit select: never email or passwordHash.
//       listPendingForActivity: async (activityId) =>
//         client.joinRequest.findMany({
//           where: { activityId, status: "PENDING" },
//           orderBy: { createdAt: "asc" },
//           select: {
//             id: true, message: true, createdAt: true,
//             user: { select: { id: true, name: true, major: true, gradYear: true, interests: true } },
//           },
//         }).then((rows) => rows.map(({ user, ...row }) => ({ ...row, requester: user }))),
//       transitionRequest: async (requestId, from, to) => {
//         try {
//           return await client.joinRequest.update({
//             where: { id: requestId, status: from },
//             data: { status: to },
//           });
//         } catch (error) {
//           if (isRecordNotFound(error)) return null;
//           throw error;
//         }
//       },
//     };
//   }
//
//   const store: JoinRequestStore = {
//     transaction: (fn, options) =>
//       db.$transaction((client) => fn(makeTx(client)), { isolationLevel: options.isolation }),
//       // isolationLevel values are "ReadCommitted" | "RepeatableRead" | "Serializable" (Prisma enum
//       // Prisma.TransactionIsolationLevel); a serialization failure surfaces as error code P2034.
//     listForUser: async (userId) => {
//       const rows = await db.joinRequest.findMany({
//         where: { userId, status: { in: ["PENDING", "APPROVED"] } },
//         orderBy: { activity: { startTime: "asc" } },
//         select: {
//           id: true, userId: true, status: true,
//           activity: {
//             select: {
//               id: true, title: true, category: true, startTime: true, location: true,
//               status: true, capacity: true, host: { select: { name: true } }, ...approvedCount,
//             },
//           },
//         },
//       });
//       return rows.map((row) => ({
//         request: { id: row.id, userId: row.userId, status: row.status as "PENDING" | "APPROVED" },
//         activity: {
//           id: row.activity.id, title: row.activity.title, category: row.activity.category,
//           startTime: row.activity.startTime, location: row.activity.location,
//           status: row.activity.status, capacity: row.activity.capacity,
//           approvedCount: row.activity._count.joinRequests, hostName: row.activity.host.name,
//         },
//       }));
//     },
//   };
//   export function getJoinRequestStore(): JoinRequestStore {
//     return store;
//   }
export function getJoinRequestStore(): JoinRequestStore {
  throw new Error("Join request store is not configured: the database is not wired up yet (TODO #1).");
}

// TODO(#1): stub for the red tests; the binding replaces it.
export function createJoinRequestStore(client: PrismaClient): JoinRequestStore {
  void client;
  throw new Error("not implemented");
}
