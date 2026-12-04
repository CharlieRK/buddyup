import { z } from "zod";

export const REPORT_DETAILS_MAX_LENGTH = 500;
export const REPORT_REASONS = ["SPAM", "HARASSMENT", "UNSAFE", "OTHER"] as const;
export const REPORT_REASON_LABELS: Record<(typeof REPORT_REASONS)[number], string> = {
  SPAM: "Spam",
  HARASSMENT: "Harassment",
  UNSAFE: "Unsafe",
  OTHER: "Other",
};

// Unknown keys (reporterId, status, ...) are stripped, never read: the reporter comes from the
// session. Empty or whitespace-only details mean "no details".
export const createReportSchema = z.object({
  targetType: z.enum(["ACTIVITY", "USER"], { error: "Pick what you are reporting." }),
  targetId: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/),
  reason: z.enum(REPORT_REASONS, { error: "Pick a reason." }),
  details: z
    .string()
    .trim()
    .max(REPORT_DETAILS_MAX_LENGTH, `Use ${REPORT_DETAILS_MAX_LENGTH} characters or fewer.`)
    .optional()
    .transform((value) => (value === "" ? undefined : value)),
});

// The transform makes `details` a required-but-possibly-undefined key; callers may omit it.
type ParsedReport = z.infer<typeof createReportSchema>;
export type CreateReportInput = Omit<ParsedReport, "details"> & { details?: string };
