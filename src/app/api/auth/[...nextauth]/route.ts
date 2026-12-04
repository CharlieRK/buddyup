import { NextRequest } from "next/server";
import { handlers } from "@/auth";
import { isThrottledAuthPath, limitLoginAttempt } from "@/lib/auth/login-rate-limit";

// Auth.js owns /api/auth/*; our own endpoints live under /api/v1. This route is public (a person
// signing in has no session yet), so there is no requireUser() here.

// Next hands the route a NextRequest built by its own copy of the class, so `instanceof` is false
// here and re-wrapping it throws ("Cannot read private member #state"). Recognize it by shape
// instead and only wrap a plain Request (tests, other callers).
function isNextRequest(request: Request): request is NextRequest {
  return "nextUrl" in request && "cookies" in request;
}

function toNextRequest(request: Request): NextRequest {
  return isNextRequest(request) ? request : new NextRequest(request);
}

export async function GET(request: Request) {
  return handlers.GET(toNextRequest(request));
}

export async function POST(request: Request) {
  // Only password-checking sign-ins are throttled, whatever the path spelling. Sign-out and the
  // rest always pass through.
  if (isThrottledAuthPath(new URL(request.url).pathname)) {
    const blocked = await limitLoginAttempt(request);
    if (blocked) return blocked;
  }
  return handlers.POST(toNextRequest(request));
}
