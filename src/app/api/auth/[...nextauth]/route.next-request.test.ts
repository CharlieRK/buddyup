// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/auth/rate-limit";

const handlers = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }));

vi.mock("@/auth", () => ({ handlers }));

import { GET, POST } from "@/app/api/auth/[...nextauth]/route";

// Found by running the app: Next passes the route a NextRequest created by its own copy of the
// class, so `request instanceof NextRequest` is false inside our module and re-wrapping it throws
// "Cannot read private member #state". A request that already looks like a NextRequest (has
// nextUrl and cookies) must be handed to Auth.js untouched.
// This route is public and handled by Auth.js, so no 401 case applies here.

function foreignNextRequest(url: string, init?: RequestInit): Request {
  const request = new Request(url, init);
  return Object.assign(request, {
    nextUrl: new URL(url),
    cookies: { get: () => undefined, getAll: () => [], has: () => false },
  });
}

beforeEach(() => {
  resetRateLimits();
  handlers.GET.mockReset();
  handlers.POST.mockReset();
  handlers.GET.mockResolvedValue(new Response("get-ok"));
  handlers.POST.mockResolvedValue(new Response("post-ok"));
});

describe("/api/auth/[...nextauth] with a NextRequest from Next's own runtime", () => {
  it("passes the same GET request object to Auth.js (US-02 AC1)", async () => {
    const request = foreignNextRequest("http://localhost/api/auth/session");
    await GET(request);
    expect(handlers.GET.mock.calls[0]?.[0]).toBe(request);
  });

  it("passes the same POST request object to Auth.js (US-02 AC1)", async () => {
    const request = foreignNextRequest("http://localhost/api/auth/signout", { method: "POST" });
    await POST(request);
    expect(handlers.POST.mock.calls[0]?.[0]).toBe(request);
  });
});
