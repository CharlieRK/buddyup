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
// - updateProfile returns null when no row matched (Prisma P2025), never throws for "missing".
export type ProfileStore = {
  findProfile(id: string): Promise<ProfileRecord | null>;
  updateProfile(id: string, data: ProfileUpdate): Promise<ProfileRecord | null>;
};

// TODO(#1): replace the body of getProfileStore() once lib/db.ts exists:
//   import { db } from "@/lib/db";
//   const select = { id: true, name: true, email: true, major: true, gradYear: true, interests: true, status: true } as const;
//   const store: ProfileStore = {
//     findProfile: (id) => db.user.findUnique({ where: { id }, select }),
//     updateProfile: async (id, data) => {
//       const { count } = await db.user.updateMany({ where: { id, status: "ACTIVE" }, data });
//       return count === 1 ? db.user.findUnique({ where: { id }, select }) : null;
//     },
//   };
//   export function getProfileStore(): ProfileStore { return store; }
// Until then it FAILS CLOSED: no in-memory profiles, the routes answer with a generic 500.
export function getProfileStore(): ProfileStore {
  throw new Error("Profile store is not configured: the database is not wired up yet (TODO #1).");
}
