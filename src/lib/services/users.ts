import { HttpError } from "@/lib/api/http-error";
import { hashPassword } from "@/lib/auth/password";
import { getUserStore, type UserStore } from "@/lib/auth/user-store";
import type { CurrentUser } from "@/lib/auth/session";
import { getProfileStore, type ProfileRecord, type ProfileStore, type ProfileUpdate } from "@/lib/services/profile-store";
import type { SignupInput } from "@/lib/validation/auth";
import type { UpdateProfileInput } from "@/lib/validation/users";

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

export type MyProfile = {
  id: string;
  name: string;
  email: string;
  major: string | null;
  gradYear: number | null;
  interests: string[];
};

// What other students see. Email, role and account status are never part of it.
export type PublicProfile = Omit<MyProfile, "email">;

const PROFILE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function profileNotFound(): HttpError {
  return new HttpError(404, "NOT_FOUND", "That profile doesn't exist.");
}

// Explicit picks, so a store that returns more columns can't leak them.
function toPublicProfile(record: ProfileRecord): PublicProfile {
  return {
    id: record.id,
    name: record.name,
    major: record.major,
    gradYear: record.gradYear,
    interests: [...record.interests],
  };
}

function toMyProfile(record: ProfileRecord): MyProfile {
  return { ...toPublicProfile(record), email: record.email };
}

export async function getMyProfile(
  user: CurrentUser,
  store: ProfileStore = getProfileStore(),
): Promise<MyProfile> {
  const record = await store.findProfile(user.id);
  if (!record) throw profileNotFound();
  return toMyProfile(record);
}

export async function updateMyProfile(
  user: CurrentUser,
  input: UpdateProfileInput,
  store: ProfileStore = getProfileStore(),
): Promise<MyProfile> {
  // Copy only the editable keys: the user id comes from the session, never from the input.
  const update: ProfileUpdate = {};
  if (input.name !== undefined) update.name = input.name;
  if (input.major !== undefined) update.major = input.major;
  if (input.gradYear !== undefined) update.gradYear = input.gradYear;
  if (input.interests !== undefined) update.interests = input.interests;

  const record = await store.updateProfile(user.id, update);
  if (!record) throw profileNotFound();
  return toMyProfile(record);
}

export async function getPublicProfile(
  _viewer: CurrentUser,
  id: string,
  store: ProfileStore = getProfileStore(),
): Promise<PublicProfile> {
  // Malformed, missing and suspended all get the same 404, so accounts can't be probed.
  if (!PROFILE_ID_PATTERN.test(id)) throw profileNotFound();
  const record = await store.findProfile(id);
  if (!record || record.status !== "ACTIVE") throw profileNotFound();
  return toPublicProfile(record);
}
