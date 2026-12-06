import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LogoutButton } from "@/components/auth/LogoutButton";

const push = vi.fn();
const refresh = vi.fn();
const signOut = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("next-auth/react", () => ({ signOut: (...args: unknown[]) => signOut(...args) }));

beforeEach(() => {
  push.mockReset();
  refresh.mockReset();
  signOut.mockReset();
});

describe("LogoutButton", () => {
  it("renders a Log out button (US-02 AC3)", () => {
    render(<LogoutButton />);
    expect(screen.getByRole("button", { name: "Log out" })).toBeInTheDocument();
  });

  it("ends the session without Auth.js redirecting, then goes to the landing page (US-02 AC3)", async () => {
    signOut.mockResolvedValue(undefined);
    render(<LogoutButton />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Log out" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(signOut).toHaveBeenCalledWith({ redirect: false });
    expect(refresh).toHaveBeenCalled();
  });

  it("does not navigate and shows an error when sign-out fails (US-02 AC3)", async () => {
    signOut.mockRejectedValue(new Error("network"));
    render(<LogoutButton />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Log out" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't log you out. Try again.");
    expect(push).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("is disabled with aria-busy while signing out (US-02 AC3)", async () => {
    let finish: (value?: unknown) => void = () => {};
    signOut.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<LogoutButton />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Log out" }));

    const button = screen.getByRole("button", { name: "Log out" });
    await waitFor(() => expect(button).toBeDisabled());
    expect(button).toHaveAttribute("aria-busy", "true");
    await user.click(button);
    expect(signOut).toHaveBeenCalledTimes(1);

    finish();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
  });
});
