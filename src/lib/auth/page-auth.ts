import { redirect } from "next/navigation";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { safeCallbackUrl } from "@/lib/auth/route-protection";

// Server-side guard for pages (the authoritative check; the proxy is only optimistic). Call it
// from a Server Component that sits behind <Suspense> (Cache Components). It re-reads the user
// from the database, so a suspended or deleted user is sent to /login even with a valid cookie.
export async function requirePageUser(callbackPath?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (user) return user;

  const callback = callbackPath ? safeCallbackUrl(callbackPath, "") : "";
  redirect(callback ? `/login?callbackUrl=${encodeURIComponent(callback)}` : "/login");
}
