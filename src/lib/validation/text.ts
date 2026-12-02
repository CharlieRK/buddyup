import { z } from "zod";

export const NO_CONTROL_CHARACTERS = "Remove line breaks and special characters.";

// Other students see names and tags, so control characters (Cc: C0, DEL, C1) and invisible format
// characters (Cf: bidi overrides and isolates, zero-width space, BOM, word joiner, soft hyphen) are
// rejected to stop spoofed text. ZWNJ (U+200C) and ZWJ (U+200D) are allowed: Persian and Indic
// scripts and emoji sequences need them (#41 review). Not global, so .test() keeps no state.
export const INVISIBLE_OR_CONTROL = /(?![\u200C\u200D])[\p{Cc}\p{Cf}]/u;

// Whitespace and joiners at either end. A joiner only means something between two characters, so
// one at an edge is dropped like a space, and text made only of joiners ends up empty. A loop, not
// an end-anchored regex: that regex backtracks over every interior run (quadratic, T25 review).
const EDGE_SPACE_OR_JOINER = /^[\s\u200C\u200D]$/u;

function isEdgeCharacter(character: string | undefined): boolean {
  return character !== undefined && EDGE_SPACE_OR_JOINER.test(character);
}

// Whitespace and both joiners are single UTF-16 code units, so indexing by code unit is safe.
function trimEdges(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && isEdgeCharacter(value[start])) start += 1;
  while (end > start && isEdgeCharacter(value[end - 1])) end -= 1;
  return value.slice(start, end);
}

export function hasNoControlCharacters(value: string): boolean {
  return !INVISIBLE_OR_CONTROL.test(value);
}

// One rule for every short display text (sign-up name, profile name, major, interests):
// NFKC first (folds lookalike compatibility forms such as fullwidth letters), then the character
// check (before trimming, which would silently strip a BOM), then the edge trim. Returns the inner
// string schema so callers add their own length rules and messages.
export function displayText(rules: (text: z.ZodString) => z.ZodString = (text) => text) {
  return z
    .string()
    .transform((value) => value.normalize("NFKC"))
    .pipe(
      rules(
        z
          .string()
          .refine(hasNoControlCharacters, NO_CONTROL_CHARACTERS)
          .overwrite(trimEdges),
      ),
    );
}
