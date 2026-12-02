import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import NewActivityPage from "@/app/(main)/activities/new/page";
import { ToastProvider } from "@/components/ui/Toast";
import { requirePageUser } from "@/lib/auth/page-auth";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/auth/page-auth", () => ({ requirePageUser: vi.fn() }));

const requireUserMock = vi.mocked(requirePageUser);

beforeEach(() => {
  requireUserMock.mockReset();
  requireUserMock.mockResolvedValue({
    id: "u1",
    name: "Ada",
    email: "ada@northeastern.edu",
    role: "USER",
  });
});

describe("/activities/new page", () => {
  it("requires a signed-in user and returns to this page after log in (not signed in)", async () => {
    await NewActivityPage();
    expect(requireUserMock).toHaveBeenCalledWith("/activities/new");
  });

  it("sends a signed-out visitor away and renders no form (not signed in)", async () => {
    requireUserMock.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(NewActivityPage()).rejects.toThrow("NEXT_REDIRECT");
  });

  it("renders one h1 'Create activity' with a subtitle in a main landmark (US-04 AC1)", async () => {
    render(<ToastProvider>{await NewActivityPage()}</ToastProvider>);
    expect(screen.getByRole("main")).toBeInTheDocument();
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Create activity");
    expect(screen.getByText("Takes about a minute. You can edit it later.")).toBeInTheDocument();
  });

  it("renders the create activity form and the live preview (US-04 AC1)", async () => {
    render(<ToastProvider>{await NewActivityPage()}</ToastProvider>);
    expect(screen.getByRole("button", { name: "Post activity" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Preview of your card" })).toBeInTheDocument();
  });
});
