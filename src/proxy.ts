import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isPublicPath, loginRedirectUrl } from "@/lib/auth/route-protection";

// OPTIMISTIC protection only. This checks that a session cookie verifies; it does not check that
// the user still exists, is active or is an admin. Pages call requirePageUser() and API routes
// call requireUser()/requireAdmin(), which re-read the user from the database. Never rely on this
// file alone.
export default auth((request) => {
  if (request.auth || isPublicPath(request.nextUrl.pathname)) return undefined;
  return NextResponse.redirect(loginRedirectUrl(request.nextUrl));
});

export const config = {
  // Everything except API routes, Next internals and static assets.
  matcher: [
    "/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
