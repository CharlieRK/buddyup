import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  db: { activity: { create: vi.fn() } },
}));

import { db } from "@/lib/db";
import { createActivity } from "@/lib/services/activities";

const input = {
  title: "Study group",
  category: "STUDY" as const,
  description: "Algorithms midterm",
  startTime: new Date(Date.now() + 3600_000).toISOString(),
  location: "Snell Library, 2nd floor",
  capacity: 6,
};

function stubCreate() {
  vi.mocked(db.activity.create).mockImplementation((async ({ data }: { data: Record<string, unknown> }) => ({
    id: "act-1",
    status: "OPEN",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...data,
  })) as never);
}

describe("createActivity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubCreate();
  });

  it("stores the activity with the caller as host (US-04 AC1)", async () => {
    await createActivity("host-1", input);
    const { data } = vi.mocked(db.activity.create).mock.calls[0][0];
    expect(data).toMatchObject({
      hostId: "host-1",
      title: "Study group",
      category: "STUDY",
      location: "Snell Library, 2nd floor",
      capacity: 6,
    });
  });

  it("converts the start time to a Date (US-04 AC1)", async () => {
    await createActivity("host-1", input);
    const { data } = vi.mocked(db.activity.create).mock.calls[0][0];
    expect(data.startTime).toEqual(new Date(input.startTime));
  });

  it("counts the host as the first member (US-04 AC5)", async () => {
    const activity = await createActivity("host-1", input);
    expect(activity.memberCount).toBe(1);
  });

  it("leaves capacity minus one spots (US-04 AC5)", async () => {
    const activity = await createActivity("host-1", { ...input, capacity: 4 });
    expect(activity.spotsLeft).toBe(3);
  });

  it("starts a new activity as OPEN (US-04 AC5)", async () => {
    const activity = await createActivity("host-1", input);
    expect(activity.status).toBe("OPEN");
  });
});
