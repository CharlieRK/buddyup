import { verifyPassword } from "@/lib/auth/password";
import { getUserStore, type UserStore } from "@/lib/auth/user-store";
import { loginSchema } from "@/lib/validation/auth";

export type AuthorizedUser = {
  id: string;
  name: string;
  email: string;
  role: "USER" | "ADMIN";
};

// Auth.js Credentials authorize(): return the user or null, never throw. Anything unexpected
// (bad input, unknown user, wrong password, suspended account, store failure) fails closed.
// TODO(#5): tell a suspended user apart (only after a correct password) and rate limit logins.
export async function authorizeCredentials(
  credentials: unknown,
  store?: UserStore,
): Promise<AuthorizedUser | null> {
  const parsed = loginSchema.safeParse(credentials);
  if (!parsed.success) return null;

  try {
    const user = await (store ?? getUserStore()).findByEmail(parsed.data.email);
    if (!user) return null;
    if (!(await verifyPassword(parsed.data.password, user.passwordHash))) return null;
    if (user.status !== "ACTIVE") return null;
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  } catch {
    return null;
  }
}
