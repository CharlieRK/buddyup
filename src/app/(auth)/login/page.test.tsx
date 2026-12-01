import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import LoginPage from "@/app/(auth)/login/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next-auth/react", () => ({ signIn: vi.fn() }));

describe("login page", () => {
  it("renders exactly one h1 'Welcome back' (US-02 AC1)", () => {
    render(<LoginPage />);
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Welcome back");
  });

  it("explains to log in with a school email (US-02 AC1)", () => {
    render(<LoginPage />);
    expect(screen.getByText("Log in with your school email.")).toBeInTheDocument();
  });

  it("renders the log in form (US-02 AC1)", () => {
    render(<LoginPage />);
    expect(screen.getByLabelText("School email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
  });
});
