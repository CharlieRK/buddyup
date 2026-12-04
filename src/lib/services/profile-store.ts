import type { PrismaClient } from "@/generated/prisma/client";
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

// TODO(#1): replace the body of getProfileStore() once lib/db.ts exists:
//   import { db } from "@/lib/db";
//   const select = { id: true, name: true, email: true, major: true, gradYear: true, interests: true, status: true } as const;
//   const store: ProfileStore = {
//     findProfile: (id) => db.user.findUnique({ where: { id }, select }),
//     // One status-scoped statement, so a suspension can't land between a write and a re-read.
//     updateProfile: async (id, data) => {
//       try {
//         return await db.user.update({ where: { id, status: "ACTIVE" }, data, select });
//       } catch (error) {
//         if (isPrismaCode(error, "P2025")) return null; // no ACTIVE row with that id
//         throw error;
//       }
//     },
//   };
//   export function getProfileStore(): ProfileStore { return store; }
// Until then it FAILS CLOSED: no in-memory profiles, the routes answer with a generic 500.
export function getProfileStore(): ProfileStore {
  throw new Error("Profile store is not configured: the database is not wired up yet (TODO #1).");
}

// TODO(#1): stub for the red tests; the binding replaces it.
export function createProfileStore(client: PrismaClient): ProfileStore {
  void client;
  throw new Error("not implemented");
}
