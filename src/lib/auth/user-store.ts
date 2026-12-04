import { db } from "@/lib/db";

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

// What the per-request session check needs. Deliberately WITHOUT passwordHash: nothing secret
// should be loaded on every request.
export type SessionUser = Pick<StoredUser, "id" | "name" | "email" | "role" | "status">;

// Session revalidation (#5) looks the user up by id on every request.
export type UserLookup = {
  findById(id: string): Promise<SessionUser | null>;
};

export type AppUserStore = UserStore & UserLookup;

// Bound to the database in #1, using the store #4 described in its TODO(#1).
// A unique-constraint race surfaces as an error with code "P2002"; createUser() maps it to 409.
const store: AppUserStore = {
  findByEmail: (email) =>
    db.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, role: true, status: true, passwordHash: true },
    }),
  create: (data) => db.user.create({ data, select: { id: true, name: true, email: true } }),
  findById: (id) =>
    db.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, role: true, status: true },
    }),
};

export function getUserStore(): AppUserStore {
  return store;
}
