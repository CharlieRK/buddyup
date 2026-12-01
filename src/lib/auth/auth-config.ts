import Credentials from "next-auth/providers/credentials";
import type { NextAuthConfig } from "next-auth";
import { authorizeCredentials } from "@/lib/auth/authorize";

export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

// AUTH_SECRET is read from the environment by Auth.js; it is never set here. Without it Auth.js
// refuses to run in production, which is the failure mode we want.
export function createAuthConfig({ secure }: { secure: boolean }): NextAuthConfig {
  return {
    providers: [
      Credentials({
        credentials: { email: {}, password: {} },
        authorize: (credentials) => authorizeCredentials(credentials),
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
        if (user) {
          token.id = user.id;
          token.role = user.role;
        }
        return token;
      },
      session({ session, token }) {
        if (typeof token.id === "string") session.user.id = token.id;
        if (token.role === "USER" || token.role === "ADMIN") session.user.role = token.role;
        return session;
      },
    },
  };
}
