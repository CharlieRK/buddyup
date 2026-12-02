import type { PrismaClient } from "@/generated/prisma/client";
import type { SeedData } from "@/lib/seed/seed-data";

export type SeedSummary = {
  users: number;
  activities: number;
  joinRequests: number;
  messages: number;
  reports: number;
};

export async function hashSeedPassword(password: string): Promise<string> {
  void password;
  throw new Error("hashSeedPassword is not implemented yet (#20).");
}

export async function seedDatabase(db: PrismaClient, data: SeedData, passwordHash: string): Promise<SeedSummary> {
  void db;
  void data;
  void passwordHash;
  throw new Error("seedDatabase is not implemented yet (#20).");
}
