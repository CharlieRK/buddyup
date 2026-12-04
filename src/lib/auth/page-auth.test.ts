// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.hoisted(() => vi.fn());
const redirect = vi.hoisted(() => vi.fn());

vi.mock("@/lib/auth/session", () => ({ getCurrentUser }));
vi.mock("next/navigation", () => ({ redirect }));

import { requirePageUser } from "@/lib/auth/page-auth";

const user = { id: "u1", name: "Sam", email: "sam@northeastern.edu", role: "USER" as const };

beforeEach(() => {
  getCurrentUser.mockReset();
  redirect.mockReset();
  // Like Next's redirect(): it never returns, it interrupts the render.
  redirect.mockImplementation((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  });
});

describe("requirePageUser", () => {
  it("returns the user when signed in (US-02 AC1)", async () => {
    getCurrentUser.mockResolvedValue(user);
    expect(await requirePageUser("/me/activities")).toEqual(user);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("redirects to /login when signed out and no path is given (US-02 AC4)", async () => {
    getCurrentUser.mockResolvedValue(null);
    await expect(requirePageUser()).rejects.toThrow("NEXT_REDIRECT:/login");
    expect(redirect).toHaveBeenCalledWith("/login");
  });

  it("redirects to /login with an encoded callbackUrl for a safe path (US-02 AC4)", async () => {
    getCurrentUser.mockResolvedValue(null);
    await expect(requirePageUser("/activities/42?tab=members")).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith(
      `/login?callbackUrl=${encodeURIComponent("/activities/42?tab=members")}`,
    );
  });

  it("drops an unsafe callback path and redirects to plain /login (security)", async () => {
    getCurrentUser.mockResolvedValue(null);
    await expect(requirePageUser("//evil.com")).rejects.toThrow("NEXT_REDIRECT:/login");
    expect(redirect).toHaveBeenCalledWith("/login");
  });

  it("redirects a suspended or deleted user, whom getCurrentUser reports as null (US-02 AC5)", async () => {
    getCurrentUser.mockResolvedValue(null);
    await expect(requirePageUser("/explore")).rejects.toThrow("NEXT_REDIRECT");
  });
});
