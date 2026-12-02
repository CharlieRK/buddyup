import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { NewActivityContent } from "@/app/(main)/activities/new/NewActivityContent";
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

// Moved from page.test.tsx: the session check now lives in this component, behind the page's
// <Suspense> (Cache Components).
describe("NewActivityContent", () => {
  it("requires a signed-in user and returns to this page after log in (not signed in)", async () => {
    await NewActivityContent();
    expect(requireUserMock).toHaveBeenCalledWith("/activities/new");
  });

  it("sends a signed-out visitor away and renders no form (not signed in)", async () => {
    requireUserMock.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(NewActivityContent()).rejects.toThrow("NEXT_REDIRECT");
  });

  it("renders the create activity form and the live preview (US-04 AC1)", async () => {
    render(<ToastProvider>{await NewActivityContent()}</ToastProvider>);
    expect(screen.getByRole("button", { name: "Post activity" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Preview of your card" })).toBeInTheDocument();
  });
});
