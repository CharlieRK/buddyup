import type { CategoryValue } from "@/lib/constants/categories";
import type { CreateActivityInput } from "@/lib/validation/activity";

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

export function combineDateAndTime(date: string, time: string): Date | null {
  void date;
  void time;
  throw new Error("not implemented");
}

export function validateActivityForm(values: ActivityFormValues): ActivityFormResult {
  void values;
  throw new Error("not implemented");
}

export function apiFieldsToFormErrors(fields: Record<string, string[]> | undefined): ActivityFormErrors {
  void fields;
  throw new Error("not implemented");
}
