import { z } from "zod";
import { CATEGORY_VALUES, type CategoryValue } from "@/lib/constants/categories";

export const FEED_DATE_VALUES = ["today", "week", "all"] as const;
export type FeedDate = (typeof FEED_DATE_VALUES)[number];
export type FeedQuery = { category?: CategoryValue; date: FeedDate };
export type FeedQueryResult =
  | { success: true; data: FeedQuery }
  | { success: false; fields: Partial<Record<"category" | "date", string[]>> };

// Shared by GET /api/v1/activities and the /explore page.
const feedQuerySchema = z.object({
  category: z.enum(CATEGORY_VALUES, { error: "Pick one of the listed categories." }).optional(),
  date: z.enum(FEED_DATE_VALUES, { error: "Use today, week or all." }).default("all"),
});

type RawParams = Record<string, string | string[] | undefined>;

// URL values: an empty value means "not set", and a repeated parameter uses its first value.
export function parseFeedQuery(params: RawParams): FeedQueryResult {
  const clean: Record<string, string> = {};
  for (const key of ["category", "date"] as const) {
    const raw = params[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value !== undefined && value !== "") clean[key] = value;
  }
  const parsed = feedQuerySchema.safeParse(clean);
  if (parsed.success) return { success: true, data: parsed.data };
  return { success: false, fields: z.flattenError(parsed.error).fieldErrors };
}
