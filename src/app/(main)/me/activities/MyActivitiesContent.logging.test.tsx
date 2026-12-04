import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MyActivitiesContent } from "@/app/(main)/me/activities/MyActivitiesContent";

vi.mock("@/lib/auth/page-auth", () => ({
  requirePageUser: async () => ({ id: "u1", name: "Ada", email: "ada@northeastern.edu", role: "USER" }),
}));
vi.mock("@/lib/services/join-requests", () => ({
  listMyRequests: async () => {
    throw new Error("connect ECONNREFUSED postgres://user:pw@host/db");
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/requests/client", () => ({ sendJoinRequest: vi.fn(), withdrawJoinRequest: vi.fn() }));

describe("My activities error logging (security)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("logs the failure by error name only, so operators can see it without secrets", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(await MyActivitiesContent({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't load your activities. Try again.");
    expect(spy).toHaveBeenCalled();
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).toContain("Error");
    expect(logged).not.toContain("postgres://");
    expect(logged).not.toContain("ECONNREFUSED");
  });
});
