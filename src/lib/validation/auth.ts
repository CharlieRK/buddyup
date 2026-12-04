import { z } from "zod";
import { displayText } from "@/lib/validation/text";
import { exceedsPasswordByteLimit, PASSWORD_MAX_BYTES } from "@/lib/auth/password-policy";

// Re-exported so existing imports of the limit from this module keep working.
export { PASSWORD_MAX_BYTES };

export const ALLOWED_EMAIL_DOMAIN = "@northeastern.edu";
export const PASSWORD_MIN_LENGTH = 8;
export const NAME_MAX_LENGTH = 60;
// RFC 5321 limit for a whole address; keeps oversized input out of the database and logs.
export const EMAIL_MAX_LENGTH = 254;

export const signupSchema = z.object({
  // Same character rule as the profile (lib/validation/text.ts), so a name accepted at sign-up can
  // always be saved again from the profile page, and the reverse (#41 review).
  name: displayText((text) =>
    text.min(1, "Enter your name.").max(NAME_MAX_LENGTH, `Use ${NAME_MAX_LENGTH} characters or fewer.`),
  ),
  // The domain check runs on the normalized (trimmed, lowercased) value. A
  // suffix match on "@northeastern.edu" rejects subdomains and look-alikes.
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(EMAIL_MAX_LENGTH, `Use ${EMAIL_MAX_LENGTH} characters or fewer.`)
    .pipe(z.email("Enter a valid email address."))
    .refine((email) => email.endsWith(ALLOWED_EMAIL_DOMAIN), {
      message: `Use your ${ALLOWED_EMAIL_DOMAIN} email address.`,
    }),
  // Passwords are never trimmed or normalized.
  // .min() counts Unicode code points (Zod 4.6.7), so one emoji counts as 1
  // character. The 72-byte cap below is what prevents bcrypt truncation.
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
    .refine((password) => !exceedsPasswordByteLimit(password), {
      message: `Use ${PASSWORD_MAX_BYTES} bytes or fewer.`,
    }),
});

export type SignupInput = z.infer<typeof signupSchema>;

// Used by Auth.js authorize(). No domain rule here (the domain is enforced at sign-up) and the
// password is never trimmed or normalized.
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(EMAIL_MAX_LENGTH, `Use ${EMAIL_MAX_LENGTH} characters or fewer.`)
    .pipe(z.email()),
  // Bounded so oversized input never reaches the store lookup or bcrypt.
  password: z
    .string()
    .min(1)
    .refine((password) => !exceedsPasswordByteLimit(password), {
      message: `Use ${PASSWORD_MAX_BYTES} bytes or fewer.`,
    }),
});

export type LoginInput = z.infer<typeof loginSchema>;
