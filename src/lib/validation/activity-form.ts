import { z } from "zod";
import type { CategoryValue } from "@/lib/constants/categories";
import { createActivitySchema, type CreateActivityInput } from "@/lib/validation/activity";

export type ActivityFormValues = {
  category: CategoryValue;
  title: string;
  description: string;
  date: string;
  time: string;
  location: string;
  capacity: number;
};

export type ActivityFormField =
  | "category"
  | "title"
  | "description"
  | "startTime"
  | "location"
  | "capacity";

// "date" and "time" are form-only: the API only knows startTime, but the form has two inputs and
// a missing one must be flagged on its own input, not on its neighbour.
export type ActivityFormErrors = Partial<Record<ActivityFormField | "date" | "time", string>>;

export type ActivityFormResult =
  | { success: true; data: CreateActivityInput }
  | { success: false; errors: ActivityFormErrors };

const FORM_FIELDS: readonly ActivityFormField[] = [
  "category",
  "title",
  "description",
  "startTime",
  "location",
  "capacity",
];

// The date and time inputs are the viewer's local time; the API takes UTC ISO.
export function combineDateAndTime(date: string, time: string): Date | null {
  if (date === "" || time === "") return null;
  const value = new Date(`${date}T${time}`);
  return Number.isNaN(value.getTime()) ? null : value;
}

// Reuses the server's schema so the form and the API can never disagree on a rule.
export function validateActivityForm(values: ActivityFormValues): ActivityFormResult {
  const startTime = combineDateAndTime(values.date, values.time);
  const description = values.description.trim();

  const parsed = createActivitySchema.safeParse({
    category: values.category,
    title: values.title,
    ...(description === "" ? {} : { description }),
    startTime: startTime ? startTime.toISOString() : "",
    location: values.location,
    capacity: values.capacity,
  });
  if (parsed.success) return { success: true, data: parsed.data };

  return {
    success: false,
    errors: placeStartTimeError(values, apiFieldsToFormErrors(z.flattenError(parsed.error).fieldErrors)),
  };
}

// See the MCP check in #7: an empty date must not be reported on the Time field.
function placeStartTimeError(values: ActivityFormValues, errors: ActivityFormErrors): ActivityFormErrors {
  if (values.date !== "" && values.time !== "") return errors;
  const placed: ActivityFormErrors = { ...errors, startTime: undefined };
  if (values.date === "") placed.date = "Pick a date.";
  if (values.time === "") placed.time = "Pick a time.";
  return placed;
}

// Keeps the first message of each field the form knows about.
export function apiFieldsToFormErrors(
  fields: Record<string, string[] | undefined> | undefined,
): ActivityFormErrors {
  const errors: ActivityFormErrors = {};
  if (!fields) return errors;
  for (const field of FORM_FIELDS) {
    const message = fields[field]?.[0];
    if (message) errors[field] = message;
  }
  return errors;
}
