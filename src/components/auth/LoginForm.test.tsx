import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LoginForm } from "@/components/auth/LoginForm";

const push = vi.fn();
const refresh = vi.fn();
const signIn = vi.fn();
let params = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
  useSearchParams: () => params,
}));
vi.mock("next-auth/react", () => ({ signIn: (...args: unknown[]) => signIn(...args) }));

const WRONG_CREDENTIALS = "Email or password is incorrect.";
const OK = { ok: true, error: undefined, code: undefined, status: 200, url: "/explore" };
const INVALID = { ok: false, error: "CredentialsSignin", code: undefined, status: 401, url: null };

async function fill(email = "ada@northeastern.edu", password = "correct horse") {
  const user = userEvent.setup();
  if (email) await user.type(screen.getByLabelText("School email"), email);
  if (password) await user.type(screen.getByLabelText("Password"), password);
  return user;
}

async function submit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Log in" }));
}

beforeEach(() => {
  push.mockReset();
  refresh.mockReset();
  signIn.mockReset();
  params = new URLSearchParams();
});

describe("LoginForm", () => {
  it("shows email and password fields, a Log in button and a Sign up link (US-02 AC1)", () => {
    render(<LoginForm />);
    expect(screen.getByLabelText("School email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", "/signup");
  });

  it("asks for an email under the field and does not call signIn (US-02 AC2)", async () => {
    render(<LoginForm />);
    await submit(await fill("", "correct horse"));
    expect(screen.getByLabelText("School email")).toHaveAccessibleDescription("Enter your school email.");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter your school email.");
    expect(signIn).not.toHaveBeenCalled();
  });

  it("asks for a password under the field and does not call signIn (US-02 AC2)", async () => {
    render(<LoginForm />);
    await submit(await fill("ada@northeastern.edu", ""));
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("Enter your password.");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter your password.");
    expect(signIn).not.toHaveBeenCalled();
  });

  it("shows both field errors when the form is empty (US-02 AC2)", async () => {
    render(<LoginForm />);
    await submit(userEvent.setup());
    expect(screen.getByLabelText("School email")).toHaveAccessibleDescription("Enter your school email.");
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("Enter your password.");
    expect(signIn).not.toHaveBeenCalled();
  });

  it("shows the generic error for a malformed email without calling signIn (US-02 AC2)", async () => {
    render(<LoginForm />);
    await submit(await fill("nope", "correct horse"));
    expect(screen.getByRole("alert")).toHaveTextContent(WRONG_CREDENTIALS);
    expect(signIn).not.toHaveBeenCalled();
  });

  it("signs in with the trimmed, lowercased email and the untouched password (US-02 AC1)", async () => {
    signIn.mockResolvedValue(OK);
    render(<LoginForm />);
    await submit(await fill("  ADA@Northeastern.edu ", " correct horse "));
    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1));
    expect(signIn).toHaveBeenCalledWith("credentials", {
      email: "ada@northeastern.edu",
      password: " correct horse ",
      redirect: false,
    });
  });

  it("goes to /explore after a successful sign-in by default (US-02 AC1)", async () => {
    signIn.mockResolvedValue(OK);
    render(<LoginForm />);
    await submit(await fill());
    await waitFor(() => expect(push).toHaveBeenCalledWith("/explore"));
  });

  it("goes to a safe callbackUrl after sign-in (US-02 AC1)", async () => {
    params = new URLSearchParams("callbackUrl=%2Factivities%2F42");
    signIn.mockResolvedValue(OK);
    render(<LoginForm />);
    await submit(await fill());
    await waitFor(() => expect(push).toHaveBeenCalledWith("/activities/42"));
  });

  it.each(["//evil.com", "https://evil.com", "/login"])(
    "ignores the unsafe callbackUrl %s and goes to /explore (security)",
    async (callbackUrl) => {
      params = new URLSearchParams({ callbackUrl });
      signIn.mockResolvedValue(OK);
      render(<LoginForm />);
      await submit(await fill());
      await waitFor(() => expect(push).toHaveBeenCalledWith("/explore"));
      expect(push).not.toHaveBeenCalledWith(callbackUrl);
    },
  );

  it("shows the generic error for wrong credentials and does not navigate (US-02 AC2)", async () => {
    signIn.mockResolvedValue(INVALID);
    render(<LoginForm />);
    await submit(await fill());
    expect(await screen.findByRole("alert")).toHaveTextContent(WRONG_CREDENTIALS);
    expect(push).not.toHaveBeenCalled();
  });

  it("shows the same message for an unknown email and a wrong password (US-02 AC2)", async () => {
    signIn.mockResolvedValue(INVALID);
    const first = render(<LoginForm />);
    await submit(await fill("nobody@northeastern.edu", "whatever pw"));
    const unknownEmail = (await screen.findByRole("alert")).textContent;
    first.unmount();

    const second = render(<LoginForm />);
    await submit(await fill("ada@northeastern.edu", "wrong password"));
    const wrongPassword = (await screen.findByRole("alert")).textContent;
    second.unmount();

    expect(unknownEmail).toBe(WRONG_CREDENTIALS);
    expect(wrongPassword).toBe(unknownEmail);
  });

  it("tells a suspended user the account is suspended (US-02 AC5)", async () => {
    signIn.mockResolvedValue({ ...INVALID, code: "account_suspended" });
    render(<LoginForm />);
    await submit(await fill());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This account is suspended. Contact the BuddyUp team.",
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("shows a too-many-attempts message for code rate_limited (rate limit)", async () => {
    signIn.mockResolvedValue({ ...INVALID, code: "rate_limited", status: 429 });
    render(<LoginForm />);
    await submit(await fill());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts. Try again in a few minutes.",
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("shows a too-many-attempts message for status 429 (rate limit)", async () => {
    signIn.mockResolvedValue({ ok: false, error: "CredentialsSignin", code: undefined, status: 429, url: null });
    render(<LoginForm />);
    await submit(await fill());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts. Try again in a few minutes.",
    );
  });

  it("shows a generic error when signIn rejects (US-02 AC2)", async () => {
    signIn.mockRejectedValue(new Error("network"));
    render(<LoginForm />);
    await submit(await fill());
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(push).not.toHaveBeenCalled();
  });

  it("disables the button with aria-busy while submitting and ignores a second click (US-02 AC1)", async () => {
    let finish: (value: unknown) => void = () => {};
    signIn.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<LoginForm />);
    const user = await fill();
    await submit(user);

    const button = screen.getByRole("button", { name: "Log in" });
    await waitFor(() => expect(button).toBeDisabled());
    expect(button).toHaveAttribute("aria-busy", "true");
    await user.click(button);
    expect(signIn).toHaveBeenCalledTimes(1);

    finish(OK);
    await waitFor(() => expect(push).toHaveBeenCalled());
  });
});
