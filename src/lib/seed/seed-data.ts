// Demo and E2E seed data (#20). Pure: no database access here, so the rules can be unit-tested.

// Fixed ids that the E2E specs depend on (E2E_HOST_ID default, report.spec.ts).
export const SEED_HOST_ID = "seed-host";
export const SEED_ACTIVITY_ID = "seeded-activity";

export type SeedCategory = "SPORTS" | "STUDY" | "FOOD" | "ARTS_CULTURE" | "OUTDOORS" | "GAMING" | "OTHER";

export type SeedUser = {
  id: string;
  email: string;
  name: string;
  role: "USER" | "ADMIN";
  status: "ACTIVE" | "SUSPENDED";
  major: string | null;
  gradYear: number | null;
  interests: string[];
};

export type SeedActivity = {
  id: string;
  hostId: string;
  title: string;
  description: string;
  category: SeedCategory;
  startTime: Date;
  location: string;
  capacity: number;
  status: "OPEN" | "FULL" | "CANCELLED" | "COMPLETED";
};

export type SeedJoinRequest = {
  id: string;
  activityId: string;
  userId: string;
  message: string | null;
  status: "PENDING" | "APPROVED" | "DECLINED" | "WITHDRAWN";
};

export type SeedMessage = { id: string; activityId: string; senderId: string; body: string };

export type SeedReport = {
  id: string;
  reporterId: string;
  targetType: "ACTIVITY" | "USER";
  targetId: string;
  reason: "SPAM" | "HARASSMENT" | "UNSAFE" | "OTHER";
  details: string | null;
  status: "OPEN" | "DISMISSED" | "ACTIONED";
  resolvedById: string | null;
};

export type SeedData = {
  users: SeedUser[];
  activities: SeedActivity[];
  joinRequests: SeedJoinRequest[];
  messages: SeedMessage[];
  reports: SeedReport[];
};

export function buildSeedData(now: Date): SeedData {
  void now;
  throw new Error("buildSeedData is not implemented yet (#20).");
}
