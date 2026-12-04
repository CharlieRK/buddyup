import { HttpError } from "@/lib/api/http-error";
import { db } from "@/lib/db";
import type { CategoryValue } from "@/lib/constants/categories";
import { campusDayEnd } from "@/lib/time/campus-time";
import type { CreateActivityInput } from "@/lib/validation/activity";
import type { FeedDate } from "@/lib/validation/activity-feed";

// The host is the first member, so a new activity always has one seat taken.
const HOST_SEATS = 1;

export async function createActivity(hostId: string, input: CreateActivityInput) {
  const activity = await db.activity.create({
    data: {
      hostId,
      title: input.title,
      category: input.category,
      description: input.description ?? "",
      startTime: new Date(input.startTime),
      location: input.location,
      capacity: input.capacity,
    },
  });
  return {
    ...activity,
    memberCount: HOST_SEATS,
    spotsLeft: activity.capacity - HOST_SEATS,
  };
}

// No pagination yet (the PRD doesn't ask for it): the feed shows the soonest activities only.
export const FEED_LIMIT = 50;

// Cancelled activities never show; COMPLETED ones are in the past anyway (US-05 AC1, AC5).
const FEED_STATUSES = ["OPEN", "FULL"] as const;

export type FeedActivity = {
  id: string;
  title: string;
  category: CategoryValue;
  startTime: Date;
  location: string;
  hostName: string;
  capacity: number;
  /** The host plus approved requests (same rule as the join request store, #10). */
  memberCount: number;
  spotsLeft: number;
  /** The viewer's relation to the activity, shown on the card instead of the time. */
  viewer: "HOSTING" | "JOINED" | "REQUESTED" | null;
};

export async function listUpcomingActivities({
  viewerId,
  category,
  date,
  now = new Date(),
}: {
  viewerId: string;
  category?: CategoryValue;
  date: FeedDate;
  now?: Date;
}): Promise<FeedActivity[]> {
  const startTime = date === "all" ? { gt: now } : { gt: now, lt: campusDayEnd(now, date === "today" ? 0 : 6) };

  const rows = await db.activity.findMany({
    where: { status: { in: [...FEED_STATUSES] }, startTime, ...(category ? { category } : {}) },
    orderBy: { startTime: "asc" },
    take: FEED_LIMIT,
    select: {
      id: true,
      title: true,
      category: true,
      startTime: true,
      location: true,
      capacity: true,
      hostId: true,
      host: { select: { name: true } },
      _count: { select: { joinRequests: { where: { status: "APPROVED" } } } },
      // Only the viewer's own live request, never other people's.
      joinRequests: {
        where: { userId: viewerId, status: { in: ["PENDING", "APPROVED"] } },
        select: { status: true },
        take: 1,
      },
    },
  });

  return rows.map((row) => {
    const memberCount = HOST_SEATS + row._count.joinRequests;
    const request = row.joinRequests[0]?.status;
    return {
      id: row.id,
      title: row.title,
      category: row.category,
      startTime: row.startTime,
      location: row.location,
      hostName: row.host.name,
      capacity: row.capacity,
      memberCount,
      spotsLeft: Math.max(0, row.capacity - memberCount),
      viewer:
        row.hostId === viewerId
          ? "HOSTING"
          : request === "APPROVED"
            ? "JOINED"
            : request === "PENDING"
              ? "REQUESTED"
              : null,
    };
  });
}

export type ActivityDetail = {
  id: string;
  title: string;
  category: CategoryValue;
  description: string;
  startTime: Date;
  location: string;
  capacity: number;
  status: "OPEN" | "FULL" | "CANCELLED" | "COMPLETED";
  /** Public profile fields only; never email, role or account status. */
  host: { id: string; name: string; major: string | null; gradYear: number | null };
  /** The host first, then approved members by approval order. */
  members: { id: string; name: string }[];
  memberCount: number;
  spotsLeft: number;
  /** Pending requests, for the host's "Manage requests (N)"; null for everyone else. */
  pendingCount: number | null;
};

// cuid()s and test ids; anything else can't be an activity, so it's a 404 without a query.
const ACTIVITY_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function activityNotFound(): HttpError {
  return new HttpError(404, "NOT_FOUND", "That activity doesn't exist.");
}

export async function getActivityDetail(viewerId: string, id: string): Promise<ActivityDetail> {
  if (!ACTIVITY_ID_PATTERN.test(id)) throw activityNotFound();

  const row = await db.activity.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      category: true,
      description: true,
      startTime: true,
      location: true,
      capacity: true,
      status: true,
      host: { select: { id: true, name: true, major: true, gradYear: true } },
      joinRequests: {
        where: { status: "APPROVED" },
        orderBy: { createdAt: "asc" },
        select: { user: { select: { id: true, name: true } } },
      },
      _count: { select: { joinRequests: { where: { status: "PENDING" } } } },
    },
  });
  if (!row) throw activityNotFound();

  const members = [{ id: row.host.id, name: row.host.name }, ...row.joinRequests.map((request) => request.user)];
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    description: row.description,
    startTime: row.startTime,
    location: row.location,
    capacity: row.capacity,
    status: row.status,
    host: row.host,
    members,
    memberCount: members.length,
    spotsLeft: Math.max(0, row.capacity - members.length),
    pendingCount: row.host.id === viewerId ? row._count.joinRequests : null,
  };
}
