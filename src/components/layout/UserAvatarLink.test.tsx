import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { getCurrentUser } from "@/lib/auth/session";
import { UserAvatarLink } from "@/components/layout/UserAvatarLink";

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: vi.fn() }));

describe("UserAvatarLink", () => {
  beforeEach(() => vi.mocked(getCurrentUser).mockReset());

  it("links the signed-in user's initials to their profile (#46 AC1)", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      id: "u1",
      name: "Haoran Lyu",
      email: "h@northeastern.edu",
      role: "USER",
    });
    render(await UserAvatarLink());

    const link = screen.getByRole("link", { name: "Your profile" });
    expect(link).toHaveAttribute("href", "/profile");
    expect(link).toHaveTextContent("HL");
    expect(link.className).toContain("focus-visible:");
    expect(link.className).toContain("size-11");
  });

  it("renders nothing when nobody is signed in (#46 AC6)", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);
    const { container } = render(await UserAvatarLink());
    expect(container).toBeEmptyDOMElement();
  });
});
