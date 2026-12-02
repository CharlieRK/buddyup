import { cookies } from "next/headers";
import { HttpError } from "@/lib/api/responses";

export type SessionUser = { id: string };

// TODO(#5): replace with Auth.js session
// Stub: outside production the `session` cookie value is taken as the user id.
// In production it is never trusted, so nobody can sign in as an arbitrary user.
export async function getCurrentUser(): Promise<SessionUser | null> {
  if (process.env.NODE_ENV === "production") return null;
  const store = await cookies();
  const id = store.get("session")?.value;
  return id ? { id } : null;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "UNAUTHORIZED", "Sign in to continue.");
  return user;
}
