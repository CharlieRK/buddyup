import { describe, expect, it } from "vitest";
import { hasNoControlCharacters, INVISIBLE_OR_CONTROL } from "@/lib/validation/text";

// Code points are written as escapes so reviewers can see exactly what each sample contains.
const ACCEPTED: ReadonlyArray<readonly [label: string, value: string]> = [
  // Persian "می‌خواهم": U+200C ZERO WIDTH NON-JOINER between می and خواهم
  ["Persian with ZWNJ", "می‌خواهم"],
  // Devanagari "क्‍ष": KA + VIRAMA + U+200D ZERO WIDTH JOINER + SSA
  ["Devanagari with ZWJ", "क्‍ष"],
  // "👩‍💻": U+1F469 WOMAN + U+200D ZWJ + U+1F4BB PERSONAL COMPUTER
  ["emoji ZWJ sequence", "\u{1F469}‍\u{1F4BB}"],
  ["plain ASCII name", "Haoran Lyu"],
  // "Zoë": precomposed U+00EB LATIN SMALL LETTER E WITH DIAERESIS
  ["precomposed diaeresis", "Zoë"],
  // "José" in NFD: "e" + U+0301 COMBINING ACUTE ACCENT
  ["NFD combining accent", "José"],
];

const REJECTED: ReadonlyArray<readonly [label: string, char: string]> = [
  ["U+202E RIGHT-TO-LEFT OVERRIDE", "‮"],
  ["U+2066 LEFT-TO-RIGHT ISOLATE", "⁦"],
  ["U+200B ZERO WIDTH SPACE", "​"],
  ["U+200F RIGHT-TO-LEFT MARK", "‏"],
  ["U+FEFF BYTE ORDER MARK", "﻿"],
  ["U+2060 WORD JOINER", "⁠"],
  ["U+00AD SOFT HYPHEN", "­"],
  ["U+000A LINE FEED", "\n"],
  ["U+0009 CHARACTER TABULATION", "\t"],
  ["U+0000 NULL", "\u0000"],
  ["U+007F DELETE", "\u007F"],
  ["U+0085 NEXT LINE", "\u0085"],
];

describe("shared text rule: hasNoControlCharacters", () => {
  it.each(ACCEPTED)("accepts %s (US-03 AC1, #41 review)", (_label, value) => {
    expect(hasNoControlCharacters(value)).toBe(true);
  });

  it.each(REJECTED)("still rejects %s inside a name (US-03 AC1, #41 review)", (_label, char) => {
    expect(hasNoControlCharacters(`Ali${char}ce`)).toBe(false);
  });
});

describe("shared text rule: INVISIBLE_OR_CONTROL", () => {
  it("is a non-global Unicode regex, so repeated checks are not stateful (#41 review)", () => {
    expect(INVISIBLE_OR_CONTROL).toBeInstanceOf(RegExp);
    expect(INVISIBLE_OR_CONTROL.unicode).toBe(true);
    expect(INVISIBLE_OR_CONTROL.global).toBe(false);
    expect(INVISIBLE_OR_CONTROL.sticky).toBe(false);
  });

  it("does not match U+200C ZWNJ or U+200D ZWJ (US-03 AC1, #41 review)", () => {
    expect(INVISIBLE_OR_CONTROL.test("‌")).toBe(false);
    expect(INVISIBLE_OR_CONTROL.test("‍")).toBe(false);
  });

  it.each(REJECTED)("matches %s (US-03 AC1, #41 review)", (_label, char) => {
    expect(INVISIBLE_OR_CONTROL.test(`Ali${char}ce`)).toBe(true);
  });
});
