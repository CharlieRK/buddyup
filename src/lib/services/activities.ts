import { db } from "@/lib/db";
import type { CreateActivityInput } from "@/lib/validation/activity";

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

// TODO(#8): red-phase stub for the Explore feed.
export const FEED_LIMIT = 50;

export type FeedActivity = {
  id: string;
  title: string;
  category: import("@/lib/constants/categories").CategoryValue;
  startTime: Date;
  location: string;
  hostName: string;
  capacity: number;
  memberCount: number;
  spotsLeft: number;
  viewer: "HOSTING" | "JOINED" | "REQUESTED" | null;
};

export async function listUpcomingActivities(_input: {
  viewerId: string;
  category?: import("@/lib/constants/categories").CategoryValue;
  date: import("@/lib/validation/activity-feed").FeedDate;
  now?: Date;
}): Promise<FeedActivity[]> {
  throw new Error("not implemented");
}
