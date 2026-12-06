import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { HttpError } from "@/lib/api/http-error";
import type { CurrentUser } from "@/lib/auth/session";
import type * as Service from "@/lib/services/join-requests";
import { ManageRequestsContent } from "@/app/(main)/activities/[id]/requests/ManageRequestsContent";

const requirePageUser = vi.fn<(callbackPath?: string) => Promise<CurrentUser>>();
const listRequestsForHost = vi.fn<typeof Service.listRequestsForHost>();
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
const refresh = vi.fn();

vi.mock("@/lib/auth/page-auth", () => ({
  requirePageUser: (callbackPath?: string) => requirePageUser(callbackPath),
}));
vi.mock("@/lib/services/join-requests", () => ({
  listRequestsForHost: (...args: Parameters<typeof Service.listRequestsForHost>) => listRequestsForHost(...args),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }), notFound: () => notFound() }));
vi.mock("@/lib/requests/client", () => ({ decideJoinRequest: vi.fn() }));

const USER: CurrentUser = { id: "host1", name: "Hana", email: "hana@northeastern.edu", role: "USER" };

const LOADED: Awaited<ReturnType<typeof Service.listRequestsForHost>> = {
  activity: { id: "act1", title: "Pickup soccer", capacity: 6, status: "OPEN", spotsTaken: 3, spotsLeft: 3 },
  requests: [
    {
      id: "r1",
      message: "Can I join?",
      createdAt: "2026-12-01T14:00:00.000Z",
      requester: { id: "u1", name: "Ada Lovelace", major: "Mathematics", gradYear: 2027, interests: ["Chess"] },
    },
  ],
};

async function renderContent(id = "act1") {
  render(await ManageRequestsContent({ params: Promise.resolve({ id }) }));
}

beforeEach(() => {
  requirePageUser.mockReset();
  listRequestsForHost.mockReset();
  notFound.mockClear();
  refresh.mockReset();
  requirePageUser.mockResolvedValue(USER);
  listRequestsForHost.mockResolvedValue(LOADED);
});

afterEach(() => vi.restoreAllMocks());

describe("ManageRequestsContent", () => {
  it("requires a signed-in user, with this page as the callback, before loading anything (US-08 AC1)", async () => {
    await renderContent();
    expect(requirePageUser).toHaveBeenCalledWith("/activities/act1/requests");
    expect(listRequestsForHost).toHaveBeenCalledWith(USER, "act1");
  });

  it("rejects with the redirect error and loads nothing when signed out (US-08 security)", async () => {
    const redirectError = new Error("NEXT_REDIRECT");
    requirePageUser.mockRejectedValue(redirectError);
    await expect(ManageRequestsContent({ params: Promise.resolve({ id: "act1" }) })).rejects.toBe(redirectError);
    expect(listRequestsForHost).not.toHaveBeenCalled();
  });

  it("shows a heading with the activity title and the pending requests with Approve and Decline (US-08 AC1, AC2)", async () => {
    await renderContent();
    expect(screen.getByRole("heading", { name: /Pickup soccer/ })).toBeInTheDocument();
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByText("Can I join?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve Ada Lovelace" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Decline Ada Lovelace" })).toBeEnabled();
  });

  it("shows the seat counter for the activity (US-08 AC4)", async () => {
    await renderContent();
    expect(screen.getByRole("img", { name: "3 of 6 spots taken" })).toBeInTheDocument();
  });

  it("disables Approve when the loaded activity is full (US-08 AC3)", async () => {
    listRequestsForHost.mockResolvedValue({
      ...LOADED,
      activity: { ...LOADED.activity, status: "FULL", spotsTaken: 6, spotsLeft: 0 },
    });
    await renderContent();
    expect(screen.getByRole("button", { name: "Approve Ada Lovelace" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Decline Ada Lovelace" })).toBeEnabled();
  });

  it("shows No pending requests. when there are none (US-08 AC1)", async () => {
    listRequestsForHost.mockResolvedValue({ ...LOADED, requests: [] });
    await renderContent();
    expect(screen.getByText("No pending requests.")).toBeInTheDocument();
  });

  it("tells a signed-in user who is not the host that only the host can manage requests (US-08 security)", async () => {
    listRequestsForHost.mockRejectedValue(new HttpError(403, "FORBIDDEN", "You can't manage this activity."));
    await renderContent();
    expect(screen.getByRole("alert")).toHaveTextContent("Only the host can manage requests.");
    expect(screen.queryByRole("button", { name: /Approve|Decline/ })).not.toBeInTheDocument();
    expect(notFound).not.toHaveBeenCalled();
  });

  it("calls notFound() when the activity does not exist (US-08 AC1)", async () => {
    listRequestsForHost.mockRejectedValue(new HttpError(404, "NOT_FOUND", "That activity doesn't exist."));
    await expect(ManageRequestsContent({ params: Promise.resolve({ id: "gone" }) })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });

  it("shows a safe alert without the original error text when loading fails (US-08 security)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    listRequestsForHost.mockRejectedValue(new Error("postgres://secret@host exploded"));
    await renderContent();
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("We couldn't load the requests. Try again.");
    expect(document.body.textContent).not.toContain("secret");
    expect(document.body.textContent).not.toContain("exploded");
  });

  it("logs the failure by error name only (US-08 security)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    listRequestsForHost.mockRejectedValue(new Error("connect ECONNREFUSED postgres://user:pw@host/db"));
    await renderContent();
    expect(spy).toHaveBeenCalled();
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).toContain("Error");
    expect(logged).not.toContain("postgres://");
    expect(logged).not.toContain("ECONNREFUSED");
  });

  it("treats an unexpected HttpError status like any other load failure (US-08 security)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    listRequestsForHost.mockRejectedValue(new HttpError(500, "INTERNAL_ERROR", "db password is hunter2"));
    await renderContent();
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't load the requests. Try again.");
    expect(document.body.textContent).not.toContain("hunter2");
  });
});
