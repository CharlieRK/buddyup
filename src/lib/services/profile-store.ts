import type { PrismaClient } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { isPrismaCode } from "@/lib/db-errors";
// Mirrors the profile columns of the Prisma `User` model. passwordHash and role are deliberately
// absent: profile code never needs them.
export type ProfileRecord = {
  id: string;
  name: string;
  email: string;
  major: string | null;
  gradYear: number | null;
  interests: string[];
  status: "ACTIVE" | "SUSPENDED";
};

export type ProfileUpdate = {
  name?: string;
  major?: string | null;
  gradYear?: number | null;
  interests?: string[];
};

// CONTRACT for the real binding (needs `export const db` = PrismaClient in lib/db.ts, #1):
// - Both methods use an explicit `select` of exactly the ProfileRecord keys (never passwordHash).
// - updateProfile is ONE statement scoped to status ACTIVE (`update` with a non-unique filter in
//   `where`, Prisma 7) and returns null when no row matched (P2025), never throws for "missing".
export type ProfileStore = {
  findProfile(id: string): Promise<ProfileRecord | null>;
  updateProfile(id: string, data: ProfileUpdate): Promise<ProfileRecord | null>;
};

const PROFILE_SELECT = {
  id: true,
  name: true,
  email: true,
  major: true,
  gradYear: true,
  interests: true,
  status: true,
} as const;

export function createProfileStore(client: PrismaClient): ProfileStore {
  return {
    findProfile: async (id) => client.user.findUnique({ where: { id }, select: PROFILE_SELECT }),
    // One status-scoped statement, so a suspension can't land between a write and a re-read.
    updateProfile: async (id, data) => {
      try {
        return await client.user.update({ where: { id, status: "ACTIVE" }, data, select: PROFILE_SELECT });
      } catch (error) {
        if (isPrismaCode(error, "P2025")) return null;
        throw error;
      }
    },
  };
}

let store: ProfileStore | undefined;

// Bound to lib/db (#1). Without DATABASE_URL the first query rejects, so callers still fail closed.
export function getProfileStore(): ProfileStore {
  store ??= createProfileStore(db);
  return store;
}
