// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const cookieStore = { get: vi.fn() };
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => cookieStore) }));

import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { HttpError } from "@/lib/api/responses";

function setSessionCookie(value: string | undefined) {
  cookieStore.get.mockReturnValue(value === undefined ? undefined : { name: "session", value });
}

describe("session stub (TODO(#5): replace with Auth.js)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("returns null when there is no session cookie", async () => {
    setSessionCookie(undefined);
    expect(await getCurrentUser()).toBeNull();
  });

  it("returns the user named by the cookie outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    setSessionCookie("user-1");
    expect(await getCurrentUser()).toEqual({ id: "user-1" });
  });

  it("always returns null in production, even with a cookie", async () => {
    vi.stubEnv("NODE_ENV", "production");
    setSessionCookie("user-1");
    expect(await getCurrentUser()).toBeNull();
  });

  it("requireUser throws HttpError(401) when signed out", async () => {
    setSessionCookie(undefined);
    await expect(requireUser()).rejects.toMatchObject({ status: 401 });
    await expect(requireUser()).rejects.toBeInstanceOf(HttpError);
  });

  it("requireUser returns the user when signed in", async () => {
    vi.stubEnv("NODE_ENV", "development");
    setSessionCookie("user-1");
    await expect(requireUser()).resolves.toEqual({ id: "user-1" });
  });
});
