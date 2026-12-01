// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createAuthConfig } from "@/lib/auth/auth-config";

// The callbacks are typed loosely by Auth.js; these helpers narrow them for the tests.
type JwtCallback = (args: { token: Record<string, unknown>; user?: Record<string, unknown> }) => unknown;
type SessionCallback = (args: {
  session: { user: Record<string, unknown> };
  token: Record<string, unknown>;
}) => unknown;

function callbacks(secure = false) {
  const config = createAuthConfig({ secure });
  return {
    jwt: config.callbacks?.jwt as unknown as JwtCallback,
    session: config.callbacks?.session as unknown as SessionCallback,
  };
}

describe("createAuthConfig", () => {
  it("uses the JWT session strategy with a 7-day maxAge (US-01 AC5)", () => {
    const config = createAuthConfig({ secure: true });
    expect(config.session).toMatchObject({ strategy: "jwt", maxAge: 604800 });
  });

  it("sets an httpOnly, sameSite=lax secure cookie in production (US-01 AC5)", () => {
    const config = createAuthConfig({ secure: true });
    expect(config.useSecureCookies).toBe(true);
    expect(config.cookies?.sessionToken?.name).toBe("__Secure-authjs.session-token");
    expect(config.cookies?.sessionToken?.options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: true,
    });
  });

  it("uses the plain cookie name and non-secure cookie in development (US-01 AC5)", () => {
    const config = createAuthConfig({ secure: false });
    expect(config.useSecureCookies).toBe(false);
    expect(config.cookies?.sessionToken?.name).toBe("authjs.session-token");
    expect(config.cookies?.sessionToken?.options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: false,
    });
  });

  it("has exactly one provider, Credentials (US-01 AC5)", () => {
    const config = createAuthConfig({ secure: false });
    expect(config.providers).toHaveLength(1);
    const provider = config.providers[0] as { id?: string; options?: { id?: string } };
    expect(provider.id ?? provider.options?.id).toBe("credentials");
  });

  it("does not hard-code a secret; it comes from AUTH_SECRET (security)", () => {
    expect(createAuthConfig({ secure: true })).not.toHaveProperty("secret");
  });

  // Contract change (#5 hardening): role used to be copied into the JWT and session at sign-in
  // and stayed valid for 7 days, so a demoted admin kept a stale role in token.role. The role now
  // lives only in the database and is read by getCurrentUser(); the token carries just the id.
  it("jwt callback copies only the id onto the token when signing in, never the role (security)", async () => {
    const token = await callbacks().jwt({ token: { sub: "u1" }, user: { id: "u1", role: "ADMIN" } });
    expect(token).toMatchObject({ id: "u1" });
    expect(token).not.toHaveProperty("role");
  });

  it("jwt callback leaves the token unchanged without a user (US-01 AC5)", async () => {
    const original = { sub: "u1", id: "u1", role: "USER" };
    expect(await callbacks().jwt({ token: { ...original } })).toEqual(original);
  });

  it("session callback exposes the id but no role, even if the token has one (security)", async () => {
    const session = (await callbacks().session({
      session: { user: { name: "Ada" } },
      token: { id: "u1", role: "ADMIN" },
    })) as { user: Record<string, unknown> };
    expect(session.user).toMatchObject({ name: "Ada", id: "u1" });
    expect(session.user).not.toHaveProperty("role");
  });
});
