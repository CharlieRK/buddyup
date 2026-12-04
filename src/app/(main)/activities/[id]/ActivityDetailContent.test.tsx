import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { ActivityDetailContent } from "@/app/(main)/activities/[id]/ActivityDetailContent";
import { HttpError } from "@/lib/api/http-error";
import { requirePageUser } from "@/lib/auth/page-auth";
import { getActivityDetail, type ActivityDetail } from "@/lib/services/activities";
import { getViewerJoinState } from "@/lib/services/join-requests";
import { formatStartTime } from "@/lib/time/campus-time";

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/auth/page-auth", () => ({ requirePageUser: vi.fn() }));
vi.mock("@/lib/services/activities", () => ({ getActivityDetail: vi.fn() }));
vi.mock("@/lib/services/join-requests", () => ({ getViewerJoinState: vi.fn() }));
// The join and report flows are #10's and #16's components (own tests); here we only check what
// the page passes them.
vi.mock("@/components/activities/JoinRequestButton", () => ({
  JoinRequestButton: (props: { viewerState: string; requestId?: string; hostName: string; activityId: string }) => (
    <p>
      join:{props.viewerState}:{props.requestId ?? "-"}:{props.hostName}:{props.activityId}
    </p>
  ),
}));
vi.mock("@/components/reports/ReportButton", () => ({
  ReportButton: (props: { targetType: string; targetId: string }) => (
    <p>
      report:{props.targetType}:{props.targetId}
    </p>
  ),
}));

// Three days out, so the card reads "<weekday>, <time>" whatever day the test runs.
const START = new Date(Date.now() + 3 * 24 * 3600_000);

const me = { id: "me", name: "Haoran Lyu", email: "me@northeastern.edu", role: "USER" as const };

const detail = (overrides: Partial<ActivityDetail> = {}): ActivityDetail => ({
  id: "act-1",
  title: "Pickup basketball, 3 on 3",
  category: "SPORTS",
  description: "Casual game, all levels welcome.",
  startTime: START,
  location: "Rec center, court 2",
  capacity: 6,
  status: "OPEN",
  host: { id: "host-1", name: "Kevin Park", major: "BS Computer Science", gradYear: 2028 },
  members: [
    { id: "host-1", name: "Kevin Park" },
    { id: "u-2", name: "Leo Martins" },
  ],
  memberCount: 2,
  spotsLeft: 4,
  pendingCount: null,
  ...overrides,
});

const renderContent = async (id = "act-1") => render(await ActivityDetailContent({ params: Promise.resolve({ id }) }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requirePageUser).mockResolvedValue(me);
  vi.mocked(getActivityDetail).mockResolvedValue(detail());
  vi.mocked(getViewerJoinState).mockResolvedValue({ viewerState: "can-request" });
});

describe("ActivityDetailContent", () => {
  it("requires a signed-in user and returns to this activity after log in (not signed in)", async () => {
    await renderContent();
    expect(requirePageUser).toHaveBeenCalledWith("/activities/act-1");
  });

  it("shows a 404 for an unknown activity (US-06)", async () => {
    vi.mocked(getActivityDetail).mockRejectedValue(new HttpError(404, "NOT_FOUND", "That activity doesn't exist."));
    await expect(renderContent("missing")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("shows every activity field under one h1 (US-06 AC1)", async () => {
    await renderContent();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Pickup basketball, 3 on 3");
    expect(screen.getByText("Sports")).toBeInTheDocument();
    expect(screen.getByText("Rec center, court 2")).toBeInTheDocument();
    expect(screen.getByText("Up to 6 people")).toBeInTheDocument();
    expect(screen.getByText("Casual game, all levels welcome.")).toBeInTheDocument();
    expect(screen.getByText(formatStartTime(START, new Date()))).toBeInTheDocument();
  });

  it("shows the host's profile summary (US-06 AC1)", async () => {
    await renderContent();
    const host = screen.getByRole("region", { name: "Host" });
    expect(within(host).getByRole("link", { name: /Kevin Park/ })).toHaveAttribute("href", "/users/host-1");
  });

  it("lists the approved members in the Who's going panel (US-06 AC1)", async () => {
    await renderContent();
    const panel = screen.getByRole("region", { name: "Who's going" });
    expect(within(panel).getByRole("img", { name: "2 of 6 spots taken" })).toBeInTheDocument();
    expect(within(panel).getByText("Kevin, Leo")).toBeInTheDocument();
    expect(within(panel).getByText("4 spots left")).toBeInTheDocument();
  });

  it.each(["can-request", "pending", "approved", "declined", "full", "closed"] as const)(
    "gives the %s viewer the join button with their state (US-06 AC2)",
    async (viewerState) => {
      vi.mocked(getViewerJoinState).mockResolvedValue({
        viewerState,
        ...(viewerState === "pending" ? { requestId: "req-1" } : {}),
      });
      await renderContent();
      const panel = screen.getByRole("region", { name: "Who's going" });
      const requestId = viewerState === "pending" ? "req-1" : "-";
      expect(within(panel).getByText(`join:${viewerState}:${requestId}:Kevin Park:act-1`)).toBeInTheDocument();
      expect(screen.getByText("report:ACTIVITY:act-1")).toBeInTheDocument();
    },
  );

  it("gives the host Manage requests with the pending count instead (US-06 AC2)", async () => {
    vi.mocked(getActivityDetail).mockResolvedValue(
      detail({ host: { id: "me", name: "Haoran Lyu", major: null, gradYear: null }, pendingCount: 2 }),
    );
    await renderContent();
    expect(screen.getByRole("link", { name: "Manage requests (2)" })).toHaveAttribute(
      "href",
      "/activities/act-1/requests",
    );
    expect(screen.queryByText(/^join:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^report:/)).not.toBeInTheDocument();
    expect(getViewerJoinState).not.toHaveBeenCalled();
  });

  it("says when the activity was cancelled (US-06)", async () => {
    vi.mocked(getActivityDetail).mockResolvedValue(detail({ status: "CANCELLED" }));
    vi.mocked(getViewerJoinState).mockResolvedValue({ viewerState: "closed" });
    await renderContent();
    expect(screen.getByText("This activity was cancelled.")).toBeInTheDocument();
  });
});
