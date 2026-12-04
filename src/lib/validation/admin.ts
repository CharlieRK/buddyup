import { z } from "zod";

export const MODERATION_ACTIONS = ["DISMISS", "REMOVE_ACTIVITY", "SUSPEND_USER"] as const;
export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

// strictObject: an admin client must not be able to smuggle in status or resolvedById.
export const resolveReportSchema = z.strictObject({
  action: z.enum(MODERATION_ACTIONS, { error: "Pick dismiss, remove activity or suspend user." }),
});
export type ResolveReportInput = z.infer<typeof resolveReportSchema>;

export const updateUserStatusSchema = z.strictObject({
  status: z.enum(["ACTIVE", "SUSPENDED"], { error: "Pick active or suspended." }),
});
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
