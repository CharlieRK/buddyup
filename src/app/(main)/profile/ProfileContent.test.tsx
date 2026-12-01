import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { CurrentUser } from "@/lib/auth/session";
import type * as Service from "@/lib/services/users";
import { ProfileContent } from "@/app/(main)/profile/ProfileContent";

const requirePageUser = vi.fn<(callbackPath?: string) => Promise<CurrentUser>>();
const getMyProfile = vi.fn<typeof Service.getMyProfile>();

vi.mock("@/lib/auth/page-auth", () => ({
  requirePageUser: (callbackPath?: string) => requirePageUser(callbackPath),
}));
vi.mock("@/lib/services/users", () => ({
  getMyProfile: (...args: Parameters<typeof Service.getMyProfile>) => getMyProfile(...args),
}));
vi.mock("@/components/profile/ProfileEditor", () => ({
  ProfileEditor: ({ initialProfile }: { initialProfile: { name: string; email: string } }) => (
    <p>
      Editor for {initialProfile.name} ({initialProfile.email})
    </p>
  ),
}));
vi.mock("@/components/auth/LogoutButton", () => ({ LogoutButton: () => <button type="button">Log out</button> }));

const USER: CurrentUser = { id: "u1", name: "Ada", email: "ada@northeastern.edu", role: "USER" };
const PROFILE = {
  id: "u1",
  name: "Ada Lovelace",
  email: "ada@northeastern.edu",
  major: "Mathematics",
  gradYear: 2027,
  interests: ["Chess"],
};

beforeEach(() => {
  requirePageUser.mockReset();
  getMyProfile.mockReset();
  requirePageUser.mockResolvedValue(USER);
  getMyProfile.mockResolvedValue(PROFILE);
});

afterEach(() => vi.restoreAllMocks());

describe("ProfileContent", () => {
  it("requires a signed-in user for /profile before loading the profile (US-03 AC2)", async () => {
    render(await ProfileContent());
    expect(requirePageUser).toHaveBeenCalledWith("/profile");
    expect(getMyProfile).toHaveBeenCalledWith(USER);
    const [authOrder] = requirePageUser.mock.invocationCallOrder;
    const [loadOrder] = getMyProfile.mock.invocationCallOrder;
    expect(authOrder).toBeLessThan(loadOrder ?? 0);
  });

  it("rejects with the redirect error and loads nothing when signed out (security)", async () => {
    const redirectError = new Error("NEXT_REDIRECT");
    requirePageUser.mockRejectedValue(redirectError);
    await expect(ProfileContent()).rejects.toBe(redirectError);
    expect(getMyProfile).not.toHaveBeenCalled();
  });

  it("renders the profile editor with the loaded profile and a Log out button (US-03 AC2)", async () => {
    render(await ProfileContent());
    expect(screen.getByText("Editor for Ada Lovelace (ada@northeastern.edu)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Log out" })).toBeInTheDocument();
  });

  it("shows a safe alert and logs only the error name when loading fails (security)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    getMyProfile.mockRejectedValue(new Error("connect ECONNREFUSED postgres://user:pw@host/db"));
    render(await ProfileContent());
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't load your profile. Try again.");
    expect(document.body.textContent).not.toContain("postgres://");
    expect(spy).toHaveBeenCalled();
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).toContain("Error");
    expect(logged).not.toContain("postgres://");
    expect(logged).not.toContain("ECONNREFUSED");
  });
});
