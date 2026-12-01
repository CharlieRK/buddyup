import { z } from "zod";

export const PROFILE_NAME_MAX_LENGTH = 60;
export const PROFILE_MAJOR_MAX_LENGTH = 60;
export const MAX_INTERESTS = 5;
export const INTEREST_MAX_LENGTH = 24;
export const GRAD_YEAR_SPAN = 6;
// Bounds the work done before dedupe; a real form never sends more than MAX_INTERESTS.
const MAX_RAW_INTERESTS = 20;

const NO_CONTROL_CHARACTERS = "Remove line breaks and special characters.";

// Other students see these strings, so control characters (Cc: C0, DEL, C1) and invisible format
// characters (Cf: bidi overrides, zero-width, BOM) are rejected to prevent spoofed names and tags.
const INVISIBLE_OR_CONTROL = /[\p{Cc}\p{Cf}]/u;

function hasNoControlCharacters(value: string): boolean {
  return !INVISIBLE_OR_CONTROL.test(value);
}

// NFKC folds lookalike compatibility forms (e.g. fullwidth letters) before trimming and dedupe.
function normalize(value: string): string {
  return value.normalize("NFKC");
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

// NFKC first, then the control check (before trim(), which would silently strip a BOM), then
// trim. Returns the inner string schema so callers add their own length rules.
function profileText(rules: (text: z.ZodString) => z.ZodString) {
  return z
    .string()
    .transform(normalize)
    .pipe(rules(z.string().refine(hasNoControlCharacters, NO_CONTROL_CHARACTERS).trim()));
}

const interestSchema = profileText((text) =>
  text
    .min(1, "Interests can't be empty.")
    .max(INTEREST_MAX_LENGTH, `Keep each interest to ${INTEREST_MAX_LENGTH} characters or fewer.`),
);

// The window starts at the given year so tests (and a long-running server) can pass "now".
// Every field is optional (PATCH), unknown keys are rejected so email, role or status can never
// be smuggled into an update.
export function updateProfileSchemaFor(currentYear: number) {
  const lastYear = currentYear + GRAD_YEAR_SPAN;
  const yearMessage = `Pick a year between ${currentYear} and ${lastYear}.`;

  return z
    .strictObject({
      name: profileText((text) =>
        text
          .min(1, "Add your name.")
          .max(PROFILE_NAME_MAX_LENGTH, `Use ${PROFILE_NAME_MAX_LENGTH} characters or fewer.`),
      ).optional(),
      major: profileText((text) =>
        text.max(PROFILE_MAJOR_MAX_LENGTH, `Use ${PROFILE_MAJOR_MAX_LENGTH} characters or fewer.`),
      )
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
