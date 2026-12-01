import { z } from "zod";

export const PROFILE_NAME_MAX_LENGTH = 60;
export const PROFILE_MAJOR_MAX_LENGTH = 60;
export const MAX_INTERESTS = 5;
export const INTEREST_MAX_LENGTH = 24;
export const GRAD_YEAR_SPAN = 6;
// Bounds the work done before dedupe; a real form never sends more than MAX_INTERESTS.
const MAX_RAW_INTERESTS = 20;

const NO_CONTROL_CHARACTERS = "Remove line breaks and special characters.";

// Checked by code point instead of a regex so no control characters live in the source.
function hasNoControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) return false;
  }
  return true;
}

function dedupeCaseInsensitive(tags: string[]): string[] {
  const seen = new Set<string>();
  return tags.filter((tag) => {
    const key = tag.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const interestSchema = z
  .string()
  .trim()
  .min(1, "Interests can't be empty.")
  .max(INTEREST_MAX_LENGTH, `Keep each interest to ${INTEREST_MAX_LENGTH} characters or fewer.`)
  .refine(hasNoControlCharacters, NO_CONTROL_CHARACTERS);

// The window starts at the given year so tests (and a long-running server) can pass "now".
// Every field is optional (PATCH), unknown keys are rejected so email, role or status can never
// be smuggled into an update.
export function updateProfileSchemaFor(currentYear: number) {
  const lastYear = currentYear + GRAD_YEAR_SPAN;
  const yearMessage = `Pick a year between ${currentYear} and ${lastYear}.`;

  return z
    .strictObject({
      name: z
        .string()
        .trim()
        .min(1, "Add your name.")
        .max(PROFILE_NAME_MAX_LENGTH, `Use ${PROFILE_NAME_MAX_LENGTH} characters or fewer.`)
        .refine(hasNoControlCharacters, NO_CONTROL_CHARACTERS)
        .optional(),
      major: z
        .string()
        .trim()
        .max(PROFILE_MAJOR_MAX_LENGTH, `Use ${PROFILE_MAJOR_MAX_LENGTH} characters or fewer.`)
        .refine(hasNoControlCharacters, NO_CONTROL_CHARACTERS)
        .transform((value) => (value === "" ? null : value))
        .nullable()
        .optional(),
      gradYear: z
        .number({ error: yearMessage })
        .int(yearMessage)
        .min(currentYear, yearMessage)
        .max(lastYear, yearMessage)
        .nullable()
        .optional(),
      interests: z
        .array(interestSchema)
        .max(MAX_RAW_INTERESTS, `Pick up to ${MAX_INTERESTS} interests.`)
        .transform(dedupeCaseInsensitive)
        .pipe(z.array(z.string()).max(MAX_INTERESTS, `Pick up to ${MAX_INTERESTS} interests.`))
        .optional(),
    })
    .refine((input) => Object.keys(input).length > 0, "Change at least one field.");
}

export const updateProfileSchema = updateProfileSchemaFor(new Date().getUTCFullYear());

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
