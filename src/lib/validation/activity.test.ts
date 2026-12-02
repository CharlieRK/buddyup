import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createActivitySchema } from "@/lib/validation/activity";

const inOneHour = () => new Date(Date.now() + 60 * 60 * 1000).toISOString();

const valid = () => ({
  title: "Pickup basketball",
  category: "SPORTS",
  description: "Bring a water bottle",
  startTime: inOneHour(),
  location: "Marino Center, court 2",
  capacity: 4,
});

function fieldErrors(input: unknown) {
  const result = createActivitySchema.safeParse(input);
  if (result.success) return null;
  return z.flattenError(result.error).fieldErrors;
}

describe("createActivitySchema", () => {
  it("accepts a complete valid activity (US-04 AC1)", () => {
    expect(createActivitySchema.safeParse(valid()).success).toBe(true);
  });

  it("requires a title of at most 80 characters (US-04 AC1)", () => {
    expect(fieldErrors({ ...valid(), title: "" })?.title).toBeDefined();
    expect(fieldErrors({ ...valid(), title: "a".repeat(81) })?.title).toBeDefined();
    expect(createActivitySchema.safeParse({ ...valid(), title: "a".repeat(80) }).success).toBe(true);
  });

  it("requires a location (US-04 AC1)", () => {
    expect(fieldErrors({ ...valid(), location: "" })?.location).toBeDefined();
    expect(fieldErrors({ ...valid(), location: undefined })?.location).toBeDefined();
  });

  it("treats the description as optional (US-04 AC1)", () => {
    const withoutDescription: Record<string, unknown> = valid();
    delete withoutDescription.description;
    expect(createActivitySchema.safeParse(withoutDescription).success).toBe(true);
  });

  it("accepts capacity 2 to 20 and rejects 1 and 21 (US-04 AC1)", () => {
    expect(createActivitySchema.safeParse({ ...valid(), capacity: 2 }).success).toBe(true);
    expect(createActivitySchema.safeParse({ ...valid(), capacity: 20 }).success).toBe(true);
    expect(fieldErrors({ ...valid(), capacity: 1 })?.capacity).toBeDefined();
    expect(fieldErrors({ ...valid(), capacity: 21 })?.capacity).toBeDefined();
  });

  it("rejects a non-integer capacity (US-04 AC1)", () => {
    expect(fieldErrors({ ...valid(), capacity: 4.5 })?.capacity).toBeDefined();
  });

  it("accepts the 7 categories (US-04 AC2)", () => {
    const categories = ["SPORTS", "STUDY", "FOOD", "ARTS_CULTURE", "OUTDOORS", "GAMING", "OTHER"];
    for (const category of categories) {
      expect(createActivitySchema.safeParse({ ...valid(), category }).success).toBe(true);
    }
  });

  it("rejects a category outside the list (US-04 AC2)", () => {
    expect(fieldErrors({ ...valid(), category: "MUSIC" })?.category).toBeDefined();
  });

  it("rejects a start time in the past (US-04 AC3)", () => {
    const past = new Date(Date.now() - 60 * 1000).toISOString();
    expect(fieldErrors({ ...valid(), startTime: past })?.startTime).toBeDefined();
  });

  it("rejects a start time that is not an ISO date (US-04 AC3)", () => {
    expect(fieldErrors({ ...valid(), startTime: "tomorrow" })?.startTime).toBeDefined();
  });
});
