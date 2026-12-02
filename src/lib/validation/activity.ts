import { z } from "zod";
import { CATEGORY_VALUES } from "@/lib/constants/categories";

export const MIN_CAPACITY = 2;
export const MAX_CAPACITY = 20;

export const createActivitySchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Add a title.")
    .max(80, "Use 80 characters or fewer."),
  category: z.enum(CATEGORY_VALUES, { error: "Pick a category." }),
  description: z.string().trim().max(500, "Use 500 characters or fewer.").optional(),
  startTime: z.iso
    .datetime({ error: "Pick a start time." })
    // Compared at parse time, so "future" is relative to each request.
    .refine((value) => new Date(value).getTime() > Date.now(), "Pick a time in the future."),
  location: z
    .string()
    .trim()
    .min(1, "Add where you'll meet.")
    .max(120, "Use 120 characters or fewer."),
  capacity: z
    .number({ error: "Set how many people can join." })
    .int("Use a whole number.")
    .min(MIN_CAPACITY, `Use at least ${MIN_CAPACITY} spots.`)
    .max(MAX_CAPACITY, `Use at most ${MAX_CAPACITY} spots.`),
});

export type CreateActivityInput = z.infer<typeof createActivitySchema>;
