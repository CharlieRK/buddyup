import { auth } from "@/auth";
import { HttpError } from "@/lib/api/http-error";
import { getUserStore } from "@/lib/auth/user-store";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: "USER" | "ADMIN";
};

// The JWT only says who signed in. Every request re-reads the user from the database so a
// deleted, suspended or demoted account loses access immediately, and the role is never taken
// from the token. Anything unexpected fails closed: no user.
export async function getCurrentUser(): Promise<CurrentUser | null> {
  try {
    const session = await auth();
    const id = session?.user?.id;
    if (typeof id !== "string" || id === "") return null;

    const user = await getUserStore().findById(id);
    if (!user || user.status !== "ACTIVE") return null;
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  } catch (error) {
    // Deliberately minimal: never log the error message (it can carry connection strings or
    // query values), the session, cookies, tokens or the user id.
    console.error("Session revalidation failed", {
      errorName: error instanceof Error ? error.name : "unknown",
    });
    return null;
  }
}

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "UNAUTHENTICATED", "Sign in to continue.");
  return user;
}

// Pure role check, kept separate so it is easy to test on its own.
export function assertAdmin(user: CurrentUser | null): CurrentUser {
  if (!user) throw new HttpError(401, "UNAUTHENTICATED", "Sign in to continue.");
  if (user.role !== "ADMIN") throw new HttpError(403, "FORBIDDEN", "You don't have access to this.");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  return assertAdmin(await getCurrentUser());
}
