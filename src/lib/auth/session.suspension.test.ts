// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import type { SessionUser } from "@/lib/auth/user-store";

// Same mocking as session.test.ts / session-revalidation.test.ts: Auth.js and the user lookup.
const auth = vi.hoisted(() => vi.fn());
const findById = vi.hoisted(() => vi.fn());
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/auth/user-store", () => ({ getUserStore: () => ({ findById }) }));

import { getCurrentUser, requireUser } from "@/lib/auth/session";

// The login message for a suspended account ("This account is suspended. Contact the BuddyUp
// team.") lives in LoginForm and is covered by its tests; this file covers the session side.

const ACTIVE: SessionUser = { id: "u9", name: "Sam Lee", email: "sam@northeastern.edu", role: "USER", status: "ACTIVE" };

async function catchError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

beforeEach(() => {
  auth.mockReset();
  findById.mockReset();
  auth.mockResolvedValue({ user: { id: "u9" }, expires: "2099-01-01" });
  findById.mockResolvedValue(ACTIVE);
});

describe("suspension by an admin ends the session (US-13 AC4)", () => {
  it("returns the user while ACTIVE, then null once the same session's user is SUSPENDED (US-13 AC4)", async () => {
    expect(await getCurrentUser()).toMatchObject({ id: "u9" });

    findById.mockResolvedValue({ ...ACTIVE, status: "SUSPENDED" });
    expect(await getCurrentUser()).toBeNull();
  });

  it("makes requireUser throw 401 UNAUTHENTICATED for the suspended user's still-valid session (US-13 AC4)", async () => {
    await expect(requireUser()).resolves.toMatchObject({ id: "u9" });

    findById.mockResolvedValue({ ...ACTIVE, status: "SUSPENDED" });
    const error = await catchError(requireUser());
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
  });

  it("re-reads the user on every call instead of caching the ACTIVE status (US-13 AC4)", async () => {
    await getCurrentUser();
    findById.mockResolvedValue({ ...ACTIVE, status: "SUSPENDED" });
    await getCurrentUser();
    expect(findById).toHaveBeenCalledTimes(2);
    expect(findById).toHaveBeenNthCalledWith(2, "u9");
  });

  it("lets a reactivated user back in on the next request (US-13 AC4)", async () => {
    findById.mockResolvedValue({ ...ACTIVE, status: "SUSPENDED" });
    expect(await getCurrentUser()).toBeNull();
    findById.mockResolvedValue(ACTIVE);
    expect(await getCurrentUser()).toMatchObject({ id: "u9" });
  });
});
