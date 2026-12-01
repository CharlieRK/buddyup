import { HttpError } from "@/lib/api/http-error";
import { hashPassword } from "@/lib/auth/password";
import { getUserStore, type UserStore } from "@/lib/auth/user-store";
import type { SignupInput } from "@/lib/validation/auth";

export type PublicUser = { id: string; name: string; email: string };

const EMAIL_TAKEN_FIELDS = { email: ["An account with this email already exists."] };

function emailTaken(): HttpError {
  return new HttpError(409, "EMAIL_TAKEN", "That email is already registered.", EMAIL_TAKEN_FIELDS);
}

// Prisma reports a unique-constraint violation with code "P2002". Matching on the code (not on
// the Prisma class) keeps this service free of the generated client.
function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

export async function createUser(
  input: SignupInput,
  store: UserStore = getUserStore(),
): Promise<PublicUser> {
  if (await store.findByEmail(input.email)) throw emailTaken();

  const passwordHash = await hashPassword(input.password);
  try {
    const user = await store.create({ name: input.name, email: input.email, passwordHash });
    // Pick fields explicitly so a store that returns more (e.g. the hash) can't leak it.
    return { id: user.id, name: user.name, email: user.email };
  } catch (error) {
    // Two sign-ups can pass the check above at the same time; the unique index decides.
    if (isUniqueConstraintError(error)) throw emailTaken();
    throw error;
  }
}
