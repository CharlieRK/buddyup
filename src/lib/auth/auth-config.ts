import Credentials from "next-auth/providers/credentials";
import type { NextAuthConfig } from "next-auth";
import { authorizeForSignIn } from "@/lib/auth/authorize";

export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

// AUTH_SECRET is read from the environment by Auth.js; it is never set here. Without it Auth.js
// refuses to run in production, which is the failure mode we want.
export function createAuthConfig({ secure }: { secure: boolean }): NextAuthConfig {
  return {
    providers: [
      Credentials({
        credentials: { email: {}, password: {} },
        authorize: (credentials) => authorizeForSignIn(credentials),
      }),
    ],
    session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_SECONDS },
    useSecureCookies: secure,
    cookies: {
      sessionToken: {
        name: secure ? "__Secure-authjs.session-token" : "authjs.session-token",
        options: { httpOnly: true, sameSite: "lax", path: "/", secure },
      },
    },
    callbacks: {
      jwt({ token, user }) {
        // Only the id goes into the token. The role is NOT cached here: a token lives for 7 days, so
        // a demoted admin would keep a stale role. getCurrentUser() reads the role from the database.
        if (user) token.id = user.id;
        return token;
      },
      session({ session, token }) {
        if (typeof token.id === "string") session.user.id = token.id;
        return session;
      },
    },
  };
}
