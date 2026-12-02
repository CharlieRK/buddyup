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

export type ActivityFormErrors = Partial<Record<ActivityFormField, string>>;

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
    errors: apiFieldsToFormErrors(z.flattenError(parsed.error).fieldErrors),
  };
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
