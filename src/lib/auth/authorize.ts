// CredentialsSignin comes from @auth/core (pinned by next-auth) because the "next-auth" entry
// point cannot be loaded by Node ESM under Vitest. It is the same class next-auth re-exports.
import { CredentialsSignin } from "@auth/core/errors";
import { verifyPassword } from "@/lib/auth/password";
import { getUserStore, type UserStore } from "@/lib/auth/user-store";
import { loginSchema } from "@/lib/validation/auth";

export type AuthorizedUser = {
  id: string;
  name: string;
  email: string;
  role: "USER" | "ADMIN";
};

export type CredentialCheck =
  | { status: "ok"; user: AuthorizedUser }
  | { status: "invalid" }
  | { status: "suspended" };

// A bcrypt hash (cost 10, same as real hashes) of a throwaway string. Verifying against it when
// the email is unknown keeps the response time close to a real login, so timing does not reveal
// which emails are registered. It protects nothing and matches no account.
export const DUMMY_PASSWORD_HASH = "$2b$10$dB7dQHqTFbamz2oZoAidZOS6gpUL7LR3f4k9lKoTaRcOV4HaQFeYu";

// Thrown (inside sign-in only) after the password was verified for a suspended account. The code
// reaches the client as `code` on the signIn() result. Never thrown for wrong credentials, so
// suspension is not revealed to someone who doesn't know the password.
export class AccountSuspendedError extends CredentialsSignin {
  code = "account_suspended";
}

// Never throws: anything unexpected (bad input, unknown user, wrong password, store failure)
// is "invalid".
export async function checkCredentials(
  credentials: unknown,
  store?: UserStore,
): Promise<CredentialCheck> {
  const parsed = loginSchema.safeParse(credentials);
  if (!parsed.success) return { status: "invalid" };

  try {
    const user = await (store ?? getUserStore()).findByEmail(parsed.data.email);
    if (!user) {
      await verifyPassword(parsed.data.password, DUMMY_PASSWORD_HASH);
      return { status: "invalid" };
    }
    if (!(await verifyPassword(parsed.data.password, user.passwordHash))) {
      return { status: "invalid" };
    }
    if (user.status !== "ACTIVE") return { status: "suspended" };
    return {
      status: "ok",
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    };
  } catch {
    return { status: "invalid" };
  }
}

// Used by Auth.js: the user, null for wrong credentials, or AccountSuspendedError.
export async function authorizeForSignIn(
  credentials: unknown,
  store?: UserStore,
): Promise<AuthorizedUser | null> {
  const result = await checkCredentials(credentials, store);
  if (result.status === "suspended") throw new AccountSuspendedError();
  return result.status === "ok" ? result.user : null;
}

// Kept for callers that only want "user or nothing" (a suspended user is nothing).
export async function authorizeCredentials(
  credentials: unknown,
  store?: UserStore,
): Promise<AuthorizedUser | null> {
  const result = await checkCredentials(credentials, store);
  return result.status === "ok" ? result.user : null;
}
