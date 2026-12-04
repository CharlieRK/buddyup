import { describe, expect, it } from "vitest";
import { buildSeedData, SEED_ACTIVITY_ID, SEED_HOST_ID, type SeedData } from "@/lib/seed/seed-data";

// Fixed "now" so the data is deterministic: Tue Dec 1, 2026, 15:00 UTC.
const NOW = new Date("2026-12-01T15:00:00Z");
const CATEGORIES = ["SPORTS", "STUDY", "FOOD", "ARTS_CULTURE", "OUTDOORS", "GAMING", "OTHER"];

function data(): SeedData {
  return buildSeedData(NOW);
}

function userByEmail(seed: SeedData, email: string) {
  const user = seed.users.find((u) => u.email === email);
  if (!user) throw new Error(`missing seed user ${email}`);
  return user;
}

function approvedCount(seed: SeedData, activityId: string): number {
  return seed.joinRequests.filter((r) => r.activityId === activityId && r.status === "APPROVED").length;
}

describe("seed data volume (#20 AC1)", () => {
  it("has exactly one admin and about eight students", () => {
    const seed = data();
    expect(seed.users.filter((u) => u.role === "ADMIN")).toHaveLength(1);
    expect(seed.users.filter((u) => u.role === "USER").length).toBeGreaterThanOrEqual(8);
  });

  it("has about ten activities across every category", () => {
    const seed = data();
    expect(seed.activities.length).toBeGreaterThanOrEqual(10);
    expect(new Set(seed.activities.map((a) => a.category))).toEqual(new Set(CATEGORIES));
  });

  it("has join requests in every status, chat messages, and reports", () => {
    const seed = data();
    expect(new Set(seed.joinRequests.map((r) => r.status))).toEqual(
      new Set(["PENDING", "APPROVED", "DECLINED", "WITHDRAWN"]),
    );
    expect(seed.messages.length).toBeGreaterThan(0);
    expect(seed.reports.length).toBeGreaterThan(0);
  });
});

describe("fixtures the E2E specs rely on", () => {
  it("has admin@, student@ and reported@ as active accounts and suspended@ as suspended", () => {
    const seed = data();
    expect(userByEmail(seed, "admin@northeastern.edu")).toMatchObject({ role: "ADMIN", status: "ACTIVE" });
    expect(userByEmail(seed, "student@northeastern.edu")).toMatchObject({ role: "USER", status: "ACTIVE" });
    expect(userByEmail(seed, "reported@northeastern.edu")).toMatchObject({ role: "USER", status: "ACTIVE" });
    expect(userByEmail(seed, "suspended@northeastern.edu")).toMatchObject({ role: "USER", status: "SUSPENDED" });
  });

  it("has a host with a full profile under the fixed id seed-host (E2E_HOST_ID default)", () => {
    const host = data().users.find((u) => u.id === SEED_HOST_ID);
    expect(SEED_HOST_ID).toBe("seed-host");
    expect(host?.major).toBeTruthy();
    expect(host?.gradYear).not.toBeNull();
    expect(host?.interests.length).toBeGreaterThan(0);
  });

  it("has seeded-activity hosted by seed-host, open with spots left, untouched by student@", () => {
    const seed = data();
    const student = userByEmail(seed, "student@northeastern.edu");
    const activity = seed.activities.find((a) => a.id === SEED_ACTIVITY_ID);
    expect(SEED_ACTIVITY_ID).toBe("seeded-activity");
    expect(activity).toMatchObject({ hostId: SEED_HOST_ID, status: "OPEN" });
    expect(1 + approvedCount(seed, SEED_ACTIVITY_ID)).toBeLessThan(activity?.capacity ?? 0);
    expect(seed.joinRequests.some((r) => r.activityId === SEED_ACTIVITY_ID && r.userId === student.id)).toBe(false);
    expect(seed.reports.some((r) => r.targetId === SEED_ACTIVITY_ID)).toBe(false);
  });

  it("has at least one open activity report and exactly one open user report, against reported@", () => {
    const seed = data();
    const reported = userByEmail(seed, "reported@northeastern.edu");
    const open = seed.reports.filter((r) => r.status === "OPEN");
    expect(open.some((r) => r.targetType === "ACTIVITY")).toBe(true);
    const openUserReports = open.filter((r) => r.targetType === "USER");
    expect(openUserReports).toHaveLength(1);
    expect(openUserReports[0]?.targetId).toBe(reported.id);
  });

  it("has pending requests on seed-host's activities for the manage-requests page", () => {
    const seed = data();
    const hostActivityIds = new Set(seed.activities.filter((a) => a.hostId === SEED_HOST_ID).map((a) => a.id));
    const pending = seed.joinRequests.filter((r) => r.status === "PENDING" && hostActivityIds.has(r.activityId));
    expect(pending.length).toBeGreaterThanOrEqual(2);
  });
});

describe("seed data follows the app's rules", () => {
  it("uses only @northeastern.edu emails, unique ids and unique emails", () => {
    const seed = data();
    expect(seed.users.every((u) => u.email.endsWith("@northeastern.edu"))).toBe(true);
    expect(new Set(seed.users.map((u) => u.email)).size).toBe(seed.users.length);
    const ids = [seed.users, seed.activities, seed.joinRequests, seed.messages, seed.reports].flatMap((rows) =>
      rows.map((row) => row.id),
    );
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id))).toBe(true);
  });

  it("schedules every activity in the future", () => {
    expect(data().activities.every((a) => a.startTime.getTime() > NOW.getTime())).toBe(true);
  });

  it("keeps capacity consistent: FULL means host + approved fills it, OPEN has room (US-08 AC4)", () => {
    const seed = data();
    expect(seed.activities.some((a) => a.status === "FULL")).toBe(true);
    for (const activity of seed.activities) {
      const taken = 1 + approvedCount(seed, activity.id);
      expect(taken).toBeLessThanOrEqual(activity.capacity);
      if (activity.status === "FULL") expect(taken).toBe(activity.capacity);
      if (activity.status === "OPEN") expect(taken).toBeLessThan(activity.capacity);
      expect(activity.capacity).toBeGreaterThanOrEqual(2);
      expect(activity.capacity).toBeLessThanOrEqual(20);
    }
  });

  it("never has a host request their own activity, and one request per user per activity", () => {
    const seed = data();
    const hostOf = new Map(seed.activities.map((a) => [a.id, a.hostId]));
    expect(seed.joinRequests.every((r) => hostOf.get(r.activityId) !== r.userId)).toBe(true);
    const pairs = seed.joinRequests.map((r) => `${r.activityId}:${r.userId}`);
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  it("only lets the host and approved members post chat messages (US-10 AC1)", () => {
    const seed = data();
    for (const message of seed.messages) {
      const activity = seed.activities.find((a) => a.id === message.activityId);
      const approved = seed.joinRequests.some(
        (r) => r.activityId === message.activityId && r.userId === message.senderId && r.status === "APPROVED",
      );
      expect(activity?.hostId === message.senderId || approved).toBe(true);
    }
  });

  it("respects the input limits (title 80, request message 200, chat 1000, report details 500)", () => {
    const seed = data();
    expect(seed.activities.every((a) => a.title.length <= 80 && a.location.length > 0)).toBe(true);
    expect(seed.joinRequests.every((r) => (r.message ?? "").length <= 200)).toBe(true);
    expect(seed.messages.every((m) => m.body.length > 0 && m.body.length <= 1000)).toBe(true);
    expect(seed.reports.every((r) => (r.details ?? "").length <= 500)).toBe(true);
  });

  it("keeps profiles within the profile rules (5 interests, graduation year window)", () => {
    const year = NOW.getUTCFullYear();
    for (const user of data().users) {
      expect(user.interests.length).toBeLessThanOrEqual(5);
      if (user.gradYear !== null) {
        expect(user.gradYear).toBeGreaterThanOrEqual(year);
        expect(user.gradYear).toBeLessThanOrEqual(year + 6);
      }
    }
  });

  it("points every relation at a seed row, and resolved reports at the admin", () => {
    const seed = data();
    const userIds = new Set(seed.users.map((u) => u.id));
    const activityIds = new Set(seed.activities.map((a) => a.id));
    const admin = userByEmail(seed, "admin@northeastern.edu");
    expect(seed.activities.every((a) => userIds.has(a.hostId))).toBe(true);
    expect(seed.joinRequests.every((r) => userIds.has(r.userId) && activityIds.has(r.activityId))).toBe(true);
    expect(seed.messages.every((m) => userIds.has(m.senderId) && activityIds.has(m.activityId))).toBe(true);
    for (const report of seed.reports) {
      expect(userIds.has(report.reporterId)).toBe(true);
      expect(report.targetType === "USER" ? userIds.has(report.targetId) : activityIds.has(report.targetId)).toBe(true);
      expect(report.reporterId).not.toBe(report.targetId);
      expect(report.resolvedById).toBe(report.status === "OPEN" ? null : admin.id);
    }
  });

  it("is deterministic for the same clock", () => {
    expect(buildSeedData(NOW)).toEqual(buildSeedData(new Date(NOW)));
  });
});
