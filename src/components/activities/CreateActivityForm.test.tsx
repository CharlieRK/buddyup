import { Activity } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CreateActivityForm } from "@/components/activities/CreateActivityForm";
import { ToastProvider } from "@/components/ui/Toast";

const push = vi.fn();
const fetchMock = vi.fn<typeof fetch>();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
}));

// Local calendar date (yyyy-mm-dd), because the date input is local time.
function localDate(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function renderForm() {
  const user = userEvent.setup();
  render(
    <ToastProvider>
      <CreateActivityForm />
    </ToastProvider>,
  );
  return user;
}

async function fillValid(user: ReturnType<typeof userEvent.setup>, date = localDate(30)) {
  await user.type(screen.getByRole("textbox", { name: "What are you doing?" }), "Pickup soccer");
  await user.type(screen.getByLabelText("Date"), date);
  await user.type(screen.getByRole("textbox", { name: "Where" }), "Marino rec center");
}

const post = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: "Post activity" }));

const capacityGroup = () => screen.getByRole("group", { name: "How many people, including you?" });
const previewCard = () => screen.getByRole("region", { name: "Preview of your card" });

beforeEach(() => {
  push.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

describe("CreateActivityForm", () => {
  it("renders every field with a visible label and a Post activity button (US-04 AC1)", () => {
    renderForm();
    expect(screen.getByRole("group", { name: "Category" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "What are you doing?" })).toBeInTheDocument();
    expect(screen.getByLabelText("Date")).toBeInTheDocument();
    expect(screen.getByLabelText("Time")).toHaveValue("18:00");
    expect(screen.getByRole("textbox", { name: "Where" })).toBeInTheDocument();
    expect(capacityGroup()).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Details (optional)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Post activity" })).toBeInTheDocument();
  });

  it("starts at 4 people and keeps capacity between 2 and 20 (US-04 AC1)", async () => {
    const user = renderForm();
    const group = within(capacityGroup());
    expect(group.getByText("4")).toBeInTheDocument();

    await user.click(group.getByRole("button", { name: "Decrease capacity" }));
    await user.click(group.getByRole("button", { name: "Decrease capacity" }));
    expect(group.getByText("2")).toBeInTheDocument();
    expect(group.getByRole("button", { name: "Decrease capacity" })).toBeDisabled();

    for (let i = 0; i < 18; i += 1) {
      await user.click(group.getByRole("button", { name: "Increase capacity" }));
    }
    expect(group.getByText("20")).toBeInTheDocument();
    expect(group.getByRole("button", { name: "Increase capacity" })).toBeDisabled();
  });

  it("offers the seven categories as single-select chips, Sports first (US-04 AC2)", async () => {
    const user = renderForm();
    const group = within(screen.getByRole("group", { name: "Category" }));
    const names = group.getAllByRole("button").map((button) => button.textContent);
    expect(names).toEqual(["Sports", "Study", "Food", "Arts & Culture", "Outdoors", "Gaming", "Other"]);
    expect(group.getByRole("button", { name: "Sports" })).toHaveAttribute("aria-pressed", "true");

    await user.click(group.getByRole("button", { name: "Food" }));
    expect(group.getByRole("button", { name: "Food" })).toHaveAttribute("aria-pressed", "true");
    expect(group.getByRole("button", { name: "Sports" })).toHaveAttribute("aria-pressed", "false");
  });

  it("shows an error under each empty field and sends nothing (US-04 AC3)", async () => {
    const user = renderForm();
    await post(user);

    expect(screen.getByRole("textbox", { name: "What are you doing?" })).toHaveAccessibleDescription("Add a title.");
    expect(screen.getByRole("textbox", { name: "Where" })).toHaveAccessibleDescription("Add where you'll meet.");
    // The time has a default (18:00), so only the empty date is wrong and only Date is flagged.
    expect(screen.getByLabelText("Date")).toHaveAccessibleDescription("Pick a date.");
    expect(screen.getByLabelText("Date")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Time")).not.toHaveAttribute("aria-invalid");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks for a time under Time when the host clears it (US-04 AC3)", async () => {
    const user = renderForm();
    await fillValid(user);
    await user.clear(screen.getByLabelText("Time"));
    await post(user);

    expect(screen.getByLabelText("Time")).toHaveAccessibleDescription("Pick a time.");
    expect(screen.getByLabelText("Date")).not.toHaveAttribute("aria-invalid");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a start time in the past and sends nothing (US-04 AC3)", async () => {
    const user = renderForm();
    await fillValid(user, localDate(-2));
    await post(user);

    expect(screen.getByLabelText("Time")).toHaveAccessibleDescription("Pick a time in the future.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("updates the preview card as the host types and picks (US-04 AC1)", async () => {
    const user = renderForm();
    expect(within(previewCard()).getByText("Your activity title")).toBeInTheDocument();
    expect(within(previewCard()).getByText("Pick a date")).toBeInTheDocument();

    await user.type(screen.getByRole("textbox", { name: "What are you doing?" }), "Ramen run");
    await user.type(screen.getByRole("textbox", { name: "Where" }), "Huntington Ave");
    await user.type(screen.getByLabelText("Date"), localDate(30));
    await user.click(within(screen.getByRole("group", { name: "Category" })).getByRole("button", { name: "Food" }));

    expect(within(previewCard()).getByText("Ramen run")).toBeInTheDocument();
    expect(within(previewCard()).getByText("Huntington Ave")).toBeInTheDocument();
    expect(within(previewCard()).getByText("Food")).toBeInTheDocument();
    expect(within(previewCard()).queryByText("Pick a date")).not.toBeInTheDocument();
  });

  it("previews spots left as capacity − 1, the host being the first member (US-04 AC5)", async () => {
    const user = renderForm();
    expect(within(previewCard()).getByText("3 spots left")).toBeInTheDocument();

    await user.click(within(capacityGroup()).getByRole("button", { name: "Increase capacity" }));
    await user.click(within(capacityGroup()).getByRole("button", { name: "Increase capacity" }));
    expect(within(previewCard()).getByText("5 spots left")).toBeInTheDocument();
  });

  it("posts the activity, shows the toast and redirects to its detail page (US-04 AC4)", async () => {
    fetchMock.mockResolvedValue(json(201, { data: { id: "act_1" } }));
    const user = renderForm();
    const date = localDate(30);
    await fillValid(user, date);
    await post(user);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/activities/act_1"));
    expect(screen.getByRole("status")).toHaveTextContent("Activity posted");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/activities");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(String(init?.body))).toEqual({
      category: "SPORTS",
      title: "Pickup soccer",
      startTime: new Date(`${date}T18:00`).toISOString(),
      location: "Marino rec center",
      capacity: 4,
    });
  });

  it("disables the button while posting so it cannot double submit (US-04 AC4)", async () => {
    let release: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
    );
    const user = renderForm();
    await fillValid(user);
    await post(user);

    expect(screen.getByRole("button", { name: "Post activity" })).toBeDisabled();
    release(json(201, { data: { id: "act_1" } }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows the server's field errors under the matching fields (US-04 AC3)", async () => {
    fetchMock.mockResolvedValue(
      json(400, {
        error: {
          code: "VALIDATION_ERROR",
          message: "Fix the highlighted fields.",
          fields: {
            title: ["Use 80 characters or fewer."],
            startTime: ["Pick a time in the future."],
          },
        },
      }),
    );
    const user = renderForm();
    await fillValid(user);
    await post(user);

    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "What are you doing?" })).toHaveAccessibleDescription(
        "Use 80 characters or fewer.",
      ),
    );
    expect(screen.getByLabelText("Time")).toHaveAccessibleDescription("Pick a time in the future.");
    expect(push).not.toHaveBeenCalled();
  });

  it("tells a signed-out user to sign in (not signed in → 401)", async () => {
    fetchMock.mockResolvedValue(json(401, { error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } }));
    const user = renderForm();
    await fillValid(user);
    await post(user);

    expect(await screen.findByRole("alert")).toHaveTextContent("Sign in to post an activity.");
    expect(push).not.toHaveBeenCalled();
  });

  it("shows a generic error when the request fails and lets the host retry (US-04 AC4)", async () => {
    fetchMock.mockRejectedValue(new TypeError("network down"));
    const user = renderForm();
    await fillValid(user);
    await post(user);

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(screen.getByRole("button", { name: "Post activity" })).toBeEnabled();
    expect(push).not.toHaveBeenCalled();
  });
});

// With cacheComponents, Next.js hides a page with React <Activity> on navigation instead of
// unmounting it, so these tests hide and show the form the same way (#66).
function renderInActivity() {
  const user = userEvent.setup();
  const tree = (mode: "visible" | "hidden") => (
    <ToastProvider>
      <Activity mode={mode}>
        <CreateActivityForm />
      </Activity>
    </ToastProvider>
  );
  const { rerender } = render(tree("visible"));
  const leaveAndComeBack = () => {
    rerender(tree("hidden"));
    rerender(tree("visible"));
  };
  return { user, leaveAndComeBack };
}

describe("CreateActivityForm after navigating away and back (#66)", () => {
  it("shows an empty form with the defaults after a successful post (#66 AC1)", async () => {
    fetchMock.mockResolvedValue(json(201, { data: { id: "act_1" } }));
    const { user, leaveAndComeBack } = renderInActivity();
    await fillValid(user);
    await user.click(within(screen.getByRole("group", { name: "Category" })).getByRole("button", { name: "Food" }));
    await user.click(within(capacityGroup()).getByRole("button", { name: "Increase capacity" }));
    await user.type(screen.getByRole("textbox", { name: "Details (optional)" }), "Bring shoes");
    await post(user);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/activities/act_1"));

    leaveAndComeBack();

    expect(screen.getByRole("textbox", { name: "What are you doing?" })).toHaveValue("");
    expect(screen.getByLabelText("Date")).toHaveValue("");
    expect(screen.getByLabelText("Time")).toHaveValue("18:00");
    expect(screen.getByRole("textbox", { name: "Where" })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: "Details (optional)" })).toHaveValue("");
    expect(within(capacityGroup()).getByText("4")).toBeInTheDocument();
    const categories = within(screen.getByRole("group", { name: "Category" }));
    expect(categories.getByRole("button", { name: "Sports" })).toHaveAttribute("aria-pressed", "true");
    expect(categories.getByRole("button", { name: "Food" })).toHaveAttribute("aria-pressed", "false");
    expect(within(previewCard()).getByText("Your activity title")).toBeInTheDocument();
    expect(within(previewCard()).getByText("3 spots left")).toBeInTheDocument();
  });

  it("enables Post activity again and posts a second activity (#66 AC2)", async () => {
    fetchMock
      .mockResolvedValueOnce(json(201, { data: { id: "act_1" } }))
      .mockResolvedValueOnce(json(201, { data: { id: "act_2" } }));
    const { user, leaveAndComeBack } = renderInActivity();
    await fillValid(user);
    await post(user);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/activities/act_1"));

    leaveAndComeBack();

    expect(screen.getByRole("button", { name: "Post activity" })).toBeEnabled();
    await fillValid(user);
    await post(user);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/activities/act_2"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps an unposted draft when the host leaves and comes back (#66 AC3)", async () => {
    const { user, leaveAndComeBack } = renderInActivity();
    await user.type(screen.getByRole("textbox", { name: "What are you doing?" }), "Pickup soccer");

    leaveAndComeBack();

    expect(screen.getByRole("textbox", { name: "What are you doing?" })).toHaveValue("Pickup soccer");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("starts fresh when the post finishes after the host has already left (#66 AC1)", async () => {
    let release: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
    );
    const user = userEvent.setup();
    const tree = (mode: "visible" | "hidden") => (
      <ToastProvider>
        <Activity mode={mode}>
          <CreateActivityForm />
        </Activity>
      </ToastProvider>
    );
    const { rerender } = render(tree("visible"));
    await fillValid(user);
    await post(user);

    rerender(tree("hidden"));
    release(json(201, { data: { id: "act_1" } }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/activities/act_1"));
    rerender(tree("visible"));

    expect(screen.getByRole("textbox", { name: "What are you doing?" })).toHaveValue("");
    expect(screen.getByRole("button", { name: "Post activity" })).toBeEnabled();
  });

  it("keeps the button disabled between a successful post and the navigation (#66 AC4)", async () => {
    fetchMock.mockResolvedValue(json(201, { data: { id: "act_1" } }));
    const { user } = renderInActivity();
    await fillValid(user);
    await post(user);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/activities/act_1"));

    expect(screen.getByRole("button", { name: "Post activity" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "What are you doing?" })).toHaveValue("Pickup soccer");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
