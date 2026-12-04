import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import SignupPage from "@/app/(auth)/signup/page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next-auth/react", () => ({ signIn: vi.fn() }));

describe("signup page", () => {
  it("renders exactly one h1 'Create your account' (US-01 AC1)", () => {
    render(<SignupPage />);
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Create your account");
  });

  it("renders the sign-up form (US-01 AC1)", () => {
    render(<SignupPage />);
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create account" })).toBeInTheDocument();
  });
});
