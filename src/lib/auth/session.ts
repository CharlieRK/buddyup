import { cookies } from "next/headers";
import { HttpError } from "@/lib/api/http-error";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: "USER" | "ADMIN";
};

// TODO(#5): replace with Auth.js session
// Until Auth.js lands there is nothing that can verify a session cookie, so this stub fails
// closed: it reads the request cookies (keeping the same dynamic-rendering behavior as the real
// implementation) but never trusts them and never returns a hard-coded identity.
export async function getCurrentUser(): Promise<CurrentUser | null> {
  await cookies();
  return null;
}

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "UNAUTHENTICATED", "Sign in to continue.");
  return user;
}

// Pure role check, kept separate so the 403 branch is testable while the stub never returns a user.
export function assertAdmin(user: CurrentUser | null): CurrentUser {
  if (!user) throw new HttpError(401, "UNAUTHENTICATED", "Sign in to continue.");
  if (user.role !== "ADMIN") throw new HttpError(403, "FORBIDDEN", "You don't have access to this.");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  return assertAdmin(await getCurrentUser());
}
