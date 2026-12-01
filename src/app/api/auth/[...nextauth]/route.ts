import { NextRequest } from "next/server";
import { handlers } from "@/auth";
import { limitLoginAttempt } from "@/lib/auth/login-rate-limit";

// Auth.js owns /api/auth/*; our own endpoints live under /api/v1. This route is public (a person
// signing in has no session yet), so there is no requireUser() here.

// Next passes a NextRequest already; wrap a plain Request (tests, other callers) instead of
// pretending it is one.
function toNextRequest(request: Request): NextRequest {
  return request instanceof NextRequest ? request : new NextRequest(request);
}

export async function GET(request: Request) {
  return handlers.GET(toNextRequest(request));
}

export async function POST(request: Request) {
  // Only credential sign-ins are throttled. Sign-out and the rest always pass through.
  if (new URL(request.url).pathname.endsWith("/callback/credentials")) {
    const blocked = await limitLoginAttempt(request);
    if (blocked) return blocked;
  }
  return handlers.POST(toNextRequest(request));
}
