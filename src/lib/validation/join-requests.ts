import { z } from "zod";

export const JOIN_MESSAGE_MAX_LENGTH = 200;

// Unknown keys (a userId, a status, a viewer state) are stripped, never read: who is asking comes
// from the session, not from the body. An empty or whitespace-only message means "no message".
export const createJoinRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .max(JOIN_MESSAGE_MAX_LENGTH, `Use ${JOIN_MESSAGE_MAX_LENGTH} characters or fewer.`)
    .optional(),
});

export type CreateJoinRequestInput = z.infer<typeof createJoinRequestSchema>;

// WITHDRAWN is the requester's action; APPROVED and DECLINED are the host's (issue #11). The
// service decides who may make each change (REQUEST_TRANSITIONS in services/join-requests.ts).
export const updateJoinRequestSchema = z.object({
  status: z.enum(["WITHDRAWN", "APPROVED", "DECLINED"]),
});

export type UpdateJoinRequestInput = z.infer<typeof updateJoinRequestSchema>;
