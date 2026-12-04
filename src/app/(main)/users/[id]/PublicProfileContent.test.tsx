import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { HttpError } from "@/lib/api/http-error";
import type { CurrentUser } from "@/lib/auth/session";
import type * as Service from "@/lib/services/users";
import { PublicProfileContent } from "@/app/(main)/users/[id]/PublicProfileContent";

const requirePageUser = vi.fn<(callbackPath?: string) => Promise<CurrentUser>>();
const getPublicProfile = vi.fn<typeof Service.getPublicProfile>();
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT ${path}`);
});

vi.mock("@/lib/auth/page-auth", () => ({
  requirePageUser: (callbackPath?: string) => requirePageUser(callbackPath),
}));
vi.mock("@/lib/services/users", () => ({
  getPublicProfile: (...args: Parameters<typeof Service.getPublicProfile>) => getPublicProfile(...args),
}));
vi.mock("next/navigation", () => ({
  notFound: () => notFound(),
  redirect: (path: string) => redirect(path),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/components/reports/ReportButton", () => ({
  ReportButton: ({ targetType, targetId }: { targetType: string; targetId: string }) => (
    <p>
      Report marker {targetType} {targetId}
    </p>
  ),
}));

const VIEWER: CurrentUser = { id: "u1", name: "Ada", email: "ada@northeastern.edu", role: "USER" };
const HOST_EMAIL = "grace.hopper@northeastern.edu";
const HOST = { id: "host1", name: "Grace Hopper", major: "Computer Science", gradYear: 2028, interests: ["Sailing"] };

async function renderContent(id = "host1") {
  render(await PublicProfileContent({ params: Promise.resolve({ id }) }));
}

beforeEach(() => {
  requirePageUser.mockReset();
  getPublicProfile.mockReset();
  notFound.mockClear();
  redirect.mockClear();
  requirePageUser.mockResolvedValue(VIEWER);
  getPublicProfile.mockResolvedValue(HOST);
});

afterEach(() => vi.restoreAllMocks());

describe("PublicProfileContent", () => {
  it("requires a signed-in user with /users/<id> as the callback before loading (US-03 AC3)", async () => {
    await renderContent();
    expect(requirePageUser).toHaveBeenCalledWith("/users/host1");
    expect(getPublicProfile).toHaveBeenCalledWith(VIEWER, "host1");
  });

  it("rejects with the redirect error and loads nothing when signed out (security)", async () => {
    const redirectError = new Error("NEXT_REDIRECT");
    requirePageUser.mockRejectedValue(redirectError);
    await expect(PublicProfileContent({ params: Promise.resolve({ id: "host1" }) })).rejects.toBe(redirectError);
    expect(getPublicProfile).not.toHaveBeenCalled();
  });

  it("shows the host's profile summary and a report action for that user (US-03 AC3)", async () => {
    await renderContent();
    expect(screen.getByRole("heading", { name: "Grace Hopper" })).toBeInTheDocument();
    expect(screen.getByText("Computer Science")).toBeInTheDocument();
    expect(screen.getByText("Class of 2028")).toBeInTheDocument();
    expect(screen.getByText("Report marker USER host1")).toBeInTheDocument();
  });

  it("never renders the email, even if the service returned one (US-03 AC3 privacy)", async () => {
    getPublicProfile.mockResolvedValue({ ...HOST, email: HOST_EMAIL } as Awaited<
      ReturnType<typeof Service.getPublicProfile>
    >);
    await renderContent();
    expect(document.body.textContent).not.toContain(HOST_EMAIL);
  });

  it("redirects to /profile when viewing your own id (US-03 AC2)", async () => {
    await expect(PublicProfileContent({ params: Promise.resolve({ id: "u1" }) })).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/profile");
    expect(getPublicProfile).not.toHaveBeenCalled();
  });

  it("calls notFound() for a missing, suspended or malformed user (US-03 AC3)", async () => {
    getPublicProfile.mockRejectedValue(new HttpError(404, "NOT_FOUND", "That doesn't exist."));
    await expect(PublicProfileContent({ params: Promise.resolve({ id: "gone" }) })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });

  it("shows a safe alert without the error text when loading fails (security)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getPublicProfile.mockRejectedValue(new Error("postgres://secret@host exploded"));
    await renderContent();
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't load this profile. Try again.");
    expect(document.body.textContent).not.toContain("secret");
    expect(notFound).not.toHaveBeenCalled();
  });
});
