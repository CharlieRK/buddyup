import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";

// #54 AC3: a signed-in visitor who opens / goes to Explore. Rendered behind Suspense so the rest of
// the landing page stays static (Cache Components); getCurrentUser() re-reads the user, so a
// suspended or deleted account stays on the landing page.
export async function SignedInRedirect(): Promise<null> {
  // Auth.js uses crypto.getRandomValues() before it reads the cookie; Cache Components needs the
  // request-time marker first (node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md).
  await connection();
  if (await getCurrentUser()) redirect("/explore");
  return null;
}
