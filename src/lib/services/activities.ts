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
