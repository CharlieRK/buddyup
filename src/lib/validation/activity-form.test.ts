import { describe, expect, it } from "vitest";
import {
  apiFieldsToFormErrors,
  combineDateAndTime,
  validateActivityForm,
  type ActivityFormValues,
} from "@/lib/validation/activity-form";

// Local calendar date (yyyy-mm-dd), because the form's date input is local time.
function localDate(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

const valid: ActivityFormValues = {
  category: "SPORTS",
  title: "Pickup soccer",
  description: "",
  date: localDate(30),
  time: "18:00",
  location: "Marino rec center",
  capacity: 4,
};

function failure(values: ActivityFormValues) {
  const result = validateActivityForm(values);
  if (result.success) throw new Error("expected validation to fail");
  return result.errors;
}

describe("combineDateAndTime", () => {
  it("combines the local date and time into one Date (US-04 AC1)", () => {
    expect(combineDateAndTime("2030-01-05", "18:00")?.getTime()).toBe(
      new Date(2030, 0, 5, 18, 0).getTime(),
    );
  });

  it("returns null when the date or time is missing (US-04 AC3)", () => {
    expect(combineDateAndTime("", "18:00")).toBeNull();
    expect(combineDateAndTime("2030-01-05", "")).toBeNull();
  });
});

describe("validateActivityForm", () => {
  it("accepts a complete form and sends the start time as UTC ISO (US-04 AC1)", () => {
    const result = validateActivityForm(valid);
    if (!result.success) throw new Error("expected validation to pass");
    expect(result.data).toEqual({
      category: "SPORTS",
      title: "Pickup soccer",
      startTime: new Date(`${valid.date}T18:00`).toISOString(),
      location: "Marino rec center",
      capacity: 4,
    });
    expect(result.data).not.toHaveProperty("description");
  });

  it("keeps a non-empty description (US-04 AC1)", () => {
    const result = validateActivityForm({ ...valid, description: "Bring water" });
    if (!result.success) throw new Error("expected validation to pass");
    expect(result.data.description).toBe("Bring water");
  });

  it("rejects a start time in the past (US-04 AC3)", () => {
    expect(failure({ ...valid, date: localDate(-1) }).startTime).toBe("Pick a time in the future.");
  });

  // Found with the Playwright MCP check: an empty date used to put its error on the Time field.
  it("asks for a date under the Date field when the date is empty (US-04 AC3)", () => {
    const errors = failure({ ...valid, date: "" });
    expect(errors.date).toBe("Pick a date.");
    expect(errors.startTime).toBeUndefined();
  });

  it("asks for a time under the Time field when only the time is empty (US-04 AC3)", () => {
    const errors = failure({ ...valid, time: "" });
    expect(errors.time).toBe("Pick a time.");
    expect(errors.date).toBeUndefined();
    expect(errors.startTime).toBeUndefined();
  });

  it("asks for a title and a location (US-04 AC3)", () => {
    const errors = failure({ ...valid, title: "  ", location: "" });
    expect(errors.title).toBe("Add a title.");
    expect(errors.location).toBe("Add where you'll meet.");
  });

  it("limits the title to 80 characters (US-04 AC3)", () => {
    expect(failure({ ...valid, title: "x".repeat(81) }).title).toBe("Use 80 characters or fewer.");
  });

  it("limits capacity to 2–20 (US-04 AC1)", () => {
    expect(failure({ ...valid, capacity: 1 }).capacity).toBe("Use at least 2 spots.");
    expect(failure({ ...valid, capacity: 21 }).capacity).toBe("Use at most 20 spots.");
  });
});

describe("apiFieldsToFormErrors", () => {
  it("keeps the first message per known field (US-04 AC3)", () => {
    expect(
      apiFieldsToFormErrors({
        title: ["Use 80 characters or fewer.", "second"],
        startTime: ["Pick a time in the future."],
      }),
    ).toEqual({ title: "Use 80 characters or fewer.", startTime: "Pick a time in the future." });
  });

  it("ignores unknown fields and a missing fields object (US-04 AC3)", () => {
    expect(apiFieldsToFormErrors({ nope: ["x"] })).toEqual({});
    expect(apiFieldsToFormErrors(undefined)).toEqual({});
  });
});
