export const CATEGORY_VALUES = [
  "SPORTS",
  "STUDY",
  "FOOD",
  "ARTS_CULTURE",
  "OUTDOORS",
  "GAMING",
  "OTHER",
] as const;

export type CategoryValue = (typeof CATEGORY_VALUES)[number];

export const CATEGORIES: Record<CategoryValue, { label: string; color: string }> = {
  SPORTS: { label: "Sports", color: "#2F5BEA" },
  STUDY: { label: "Study", color: "#7A4FD6" },
  FOOD: { label: "Food", color: "#E07A1F" },
  ARTS_CULTURE: { label: "Arts & Culture", color: "#C2367A" },
  OUTDOORS: { label: "Outdoors", color: "#178A5C" },
  GAMING: { label: "Gaming", color: "#0E8FA3" },
  OTHER: { label: "Other", color: "#6B7591" },
};
