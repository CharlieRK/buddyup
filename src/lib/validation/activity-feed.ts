import type { CategoryValue } from "@/lib/constants/categories";

// TODO(#8): red-phase stub.
export const FEED_DATE_VALUES = ["today", "week", "all"] as const;
export type FeedDate = (typeof FEED_DATE_VALUES)[number];
export type FeedQuery = { category?: CategoryValue; date: FeedDate };
export type FeedQueryResult =
  | { success: true; data: FeedQuery }
  | { success: false; fields: Partial<Record<"category" | "date", string[]>> };

export function parseFeedQuery(_params: Record<string, string | string[] | undefined>): FeedQueryResult {
  throw new Error("not implemented");
}
