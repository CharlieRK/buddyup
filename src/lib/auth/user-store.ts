export type StoredUser = {
  id: string;
  name: string;
  email: string;
  role: "USER" | "ADMIN";
  status: "ACTIVE" | "SUSPENDED";
  passwordHash: string;
};

export type UserStore = {
  findByEmail(email: string): Promise<StoredUser | null>;
  create(data: { name: string; email: string; passwordHash: string }): Promise<{
    id: string;
    name: string;
    email: string;
  }>;
};

// TODO(#1): bind this to the real database once `src/lib/db.ts` exists (Haoran, issue #1).
// Until then this FAILS CLOSED: there is no fake store and no in-memory user list, so sign-up
// and sign-in answer with a generic 500 / null instead of pretending to work.
//
// Replace the body of getUserStore() with (needs `export const db` = PrismaClient in lib/db.ts):
//
//   import { db } from "@/lib/db";
//
//   const store: UserStore = {
//     findByEmail: (email) =>
//       db.user.findUnique({
//         where: { email },
//         select: { id: true, name: true, email: true, role: true, status: true, passwordHash: true },
//       }),
//     create: (data) =>
//       db.user.create({ data, select: { id: true, name: true, email: true } }),
//   };
//   export function getUserStore(): UserStore {
//     return store;
//   }
//
// A unique-constraint race surfaces as an error with code "P2002"; createUser() maps it to 409.
export function getUserStore(): UserStore {
  throw new Error("User store is not configured: the database is not wired up yet (TODO #1).");
}
