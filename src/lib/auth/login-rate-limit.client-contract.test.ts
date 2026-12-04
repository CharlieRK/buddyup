import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signIn } from "next-auth/react";
import { limitLoginAttempt } from "@/lib/auth/login-rate-limit";
import { resetRateLimits } from "@/lib/auth/rate-limit";

// Contract test: the REAL next-auth client must turn our blocked response into
// { error: "CredentialsSignin", code: "rate_limited", status: 429 }. Relevant client code is
// signIn() in node_modules/next-auth/react.js: it reads new URL(data.url).searchParams.

function loginAttempt(): Request {
  return new Request("http://localhost/api/auth/callback/credentials", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "x-forwarded-for": "203.0.113.7" },
    body: new URLSearchParams({
      email: "ada@northeastern.edu",
      password: "pw",
      csrfToken: "t",
      callbackUrl: "http://localhost/",
    }),
  });
}

async function blockedResponse(): Promise<Response> {
  let last: Response | null = null;
  for (let i = 0; i < 6; i += 1) last = await limitLoginAttempt(loginAttempt());
  if (!last) throw new Error("expected the 6th attempt to be blocked");
  return last;
}

function json(payload: unknown): Response {
  return Response.json(payload);
}

const fetchMock = vi.fn<(input: unknown, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  resetRateLimits();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe("next-auth client contract", () => {
  it("surfaces a blocked login as error CredentialsSignin, code rate_limited, status 429 (rate limit)", async () => {
    const blocked = await blockedResponse();
    fetchMock.mockImplementation(async (input) => {
      const { pathname } = new URL(String(input), "http://localhost");
      if (pathname === "/api/auth/providers") {
        return json({
          credentials: {
            id: "credentials",
            name: "Credentials",
            type: "credentials",
            signinUrl: "http://localhost/api/auth/signin/credentials",
            callbackUrl: "http://localhost/api/auth/callback/credentials",
          },
        });
      }
      if (pathname === "/api/auth/csrf") return json({ csrfToken: "t" });
      if (pathname === "/api/auth/callback/credentials") return blocked;
      throw new Error(`unexpected request to ${pathname}`);
    });

    const result = await signIn("credentials", {
      email: "ada@northeastern.edu",
      password: "pw",
      redirect: false,
    });

    expect(result).toMatchObject({ error: "CredentialsSignin", code: "rate_limited", status: 429, ok: false });
  });
});
