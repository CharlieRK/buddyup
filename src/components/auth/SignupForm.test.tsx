import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SignupForm } from "@/components/auth/SignupForm";

const push = vi.fn();
const signIn = vi.fn();
const fetchMock = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next-auth/react", () => ({ signIn: (...args: unknown[]) => signIn(...args) }));

const GENERIC_ERROR = "Something went wrong. Try again.";

function jsonResponse(status: number, payload: unknown) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function fill(name = "Ada Lovelace", email = "ada@northeastern.edu", password = "correct horse") {
  const user = userEvent.setup();
  if (name) await user.type(screen.getByLabelText("Name"), name);
  if (email) await user.type(screen.getByLabelText("School email"), email);
  if (password) await user.type(screen.getByLabelText("Password"), password);
  return user;
}

beforeEach(() => {
  push.mockReset();
  signIn.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

describe("SignupForm", () => {
  it("shows name, email and password fields and a Create account button (US-01 AC1)", () => {
    render(<SignupForm />);
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(screen.getByLabelText("School email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create account" })).toBeInTheDocument();
  });

  it("links to the log in page (US-01 AC1)", () => {
    render(<SignupForm />);
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  });

  it("shows a clear error for a non-northeastern email and does not call fetch (US-01 AC2)", async () => {
    render(<SignupForm />);
    const user = await fill("Ada Lovelace", "ada@gmail.com");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    const input = screen.getByLabelText("School email");
    expect(input).toHaveAccessibleDescription("Use your @northeastern.edu email address.");
    expect(screen.getByRole("alert")).toHaveTextContent("Use your @northeastern.edu email address.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows a clear error for a password under 8 characters and does not call fetch (US-01 AC3)", async () => {
    render(<SignupForm />);
    const user = await fill("Ada Lovelace", "ada@northeastern.edu", "short");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("Use at least 8 characters.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows an error under the name field when it is empty (US-01 AC1)", async () => {
    render(<SignupForm />);
    const user = await fill("", "ada@northeastern.edu", "correct horse");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription("Enter your name.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts name, email and password as JSON when valid (US-01 AC1)", async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { data: { id: "u1" } }));
    signIn.mockResolvedValue({ ok: true, error: undefined });
    render(<SignupForm />);
    const user = await fill();
    await user.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/auth/signup");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("content-type")).toContain("application/json");
    expect(JSON.parse(String(init.body))).toEqual({
      name: "Ada Lovelace",
      email: "ada@northeastern.edu",
      password: "correct horse",
    });
  });

  it("signs in and goes to profile setup after a 201 (US-01 AC5)", async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { data: { id: "u1" } }));
    signIn.mockResolvedValue({ ok: true, error: undefined });
    render(<SignupForm />);
    const user = await fill();
    await user.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/profile"));
    expect(signIn).toHaveBeenCalledWith("credentials", {
      email: "ada@northeastern.edu",
      password: "correct horse",
      redirect: false,
    });
  });

  it("does not go to profile when sign-in fails and offers the Log in link (US-01 AC5)", async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { data: { id: "u1" } }));
    signIn.mockResolvedValue({ error: "CredentialsSignin", ok: false });
    render(<SignupForm />);
    const user = await fill();
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(
      await screen.findByText("Your account was created, but we couldn't sign you in. Log in to continue."),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  });

  it("shows the duplicate email error under the email field (US-01 AC4)", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(409, {
        error: {
          code: "EMAIL_TAKEN",
          fields: { email: ["An account with this email already exists."] },
        },
      }),
    );
    render(<SignupForm />);
    const user = await fill();
    await user.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() =>
      expect(screen.getByLabelText("School email")).toHaveAccessibleDescription(
        "An account with this email already exists.",
      ),
    );
    expect(signIn).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it.each([
    ["a 429 response", () => fetchMock.mockResolvedValue(jsonResponse(429, { error: { code: "RATE_LIMITED" } }))],
    ["a 500 response", () => fetchMock.mockResolvedValue(jsonResponse(500, { error: { code: "INTERNAL_ERROR" } }))],
    ["a rejected fetch", () => fetchMock.mockRejectedValue(new TypeError("network"))],
  ])("shows a generic error in an alert on %s (rate limit)", async (_name, arrange) => {
    arrange();
    render(<SignupForm />);
    const user = await fill();
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(GENERIC_ERROR);
    expect(signIn).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("disables the button and sets aria-busy while submitting (security)", async () => {
    let resolveFetch: (response: Response) => void = () => {};
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => (resolveFetch = resolve)));
    signIn.mockResolvedValue({ ok: true, error: undefined });
    render(<SignupForm />);
    const user = await fill();
    await user.click(screen.getByRole("button", { name: "Create account" }));
    const button = await screen.findByRole("button", { name: "Create account" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    await user.click(button);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    resolveFetch(jsonResponse(201, { data: { id: "u1" } }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/profile"));
  });
});
