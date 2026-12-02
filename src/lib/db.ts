import type { PrismaClient } from "@/generated/prisma/client";

// TODO(#1): replace with the real Prisma client using the @prisma/adapter-pg driver adapter.
export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get() {
    throw new Error("database not configured");
  },
});
