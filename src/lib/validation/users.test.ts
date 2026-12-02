import { describe, expect, it } from "vitest";
import {
  GRAD_YEAR_SPAN,
  INTEREST_MAX_LENGTH,
  MAX_INTERESTS,
  PROFILE_MAJOR_MAX_LENGTH,
  PROFILE_NAME_MAX_LENGTH,
  updateProfileSchema,
  updateProfileSchemaFor,
} from "@/lib/validation/users";

// A fixed year keeps the graduation-year window deterministic.
const schema = updateProfileSchemaFor(2026);

function issuesFor(input: unknown) {
  const result = schema.safeParse(input);
  expect(result.success, JSON.stringify(input)).toBe(false);
  return result.success ? [] : result.error.issues;
}

describe("profile limits", () => {
  it("caps name and major at 60, interests at 5 tags of 24 characters, years at 6 ahead (US-03 AC1)", () => {
    expect(PROFILE_NAME_MAX_LENGTH).toBe(60);
    expect(PROFILE_MAJOR_MAX_LENGTH).toBe(60);
    expect(MAX_INTERESTS).toBe(5);
    expect(INTEREST_MAX_LENGTH).toBe(24);
    expect(GRAD_YEAR_SPAN).toBe(6);
  });
});

describe("updateProfileSchemaFor: fields (US-03 AC1)", () => {
  it("accepts display name, major, graduation year and interests, trimming the strings (US-03 AC1)", () => {
    expect(
      schema.parse({ name: "  Ada Lovelace ", major: " Mathematics ", gradYear: 2027, interests: [" Chess "] }),
    ).toEqual({ name: "Ada Lovelace", major: "Mathematics", gradYear: 2027, interests: ["Chess"] });
  });

  it("accepts a single field on its own, since every field is optional (US-03 AC2)", () => {
    expect(schema.parse({ gradYear: null })).toEqual({ gradYear: null });
  });

  it("rejects an empty object with a form-level issue (US-03 AC2)", () => {
    expect(issuesFor({}).some((issue) => issue.path.length === 0)).toBe(true);
  });

  it("rejects an empty or whitespace-only name with Add your name. (US-03 AC1)", () => {
    for (const name of ["", "   "]) {
      const [issue] = issuesFor({ name });
      expect(issue?.path).toEqual(["name"]);
      expect(issue?.message).toBe("Add your name.");
    }
  });

  it("accepts a 60-character name and rejects 61 with Use 60 characters or fewer. (US-03 AC1)", () => {
    expect(schema.safeParse({ name: "a".repeat(60) }).success).toBe(true);
    const [issue] = issuesFor({ name: "a".repeat(61) });
    expect(issue?.path).toEqual(["name"]);
    expect(issue?.message).toBe("Use 60 characters or fewer.");
  });

  it("turns an empty major into null, accepts null and rejects 61 characters (US-03 AC1)", () => {
    expect(schema.parse({ major: "" })).toEqual({ major: null });
    expect(schema.parse({ major: "   " })).toEqual({ major: null });
    expect(schema.parse({ major: null })).toEqual({ major: null });
    expect(schema.safeParse({ major: "m".repeat(60) }).success).toBe(true);
    expect(issuesFor({ major: "m".repeat(61) })[0]?.path).toEqual(["major"]);
  });

  it("accepts graduation years from the current year to 6 years ahead (US-03 AC1)", () => {
    expect(schema.parse({ gradYear: 2026 })).toEqual({ gradYear: 2026 });
    expect(schema.parse({ gradYear: 2032 })).toEqual({ gradYear: 2032 });
  });

  it("rejects a graduation year outside the window or not whole with the window message (US-03 AC1)", () => {
    for (const gradYear of [2025, 2033, 2027.5]) {
      const [issue] = issuesFor({ gradYear });
      expect(issue?.path).toEqual(["gradYear"]);
      expect(issue?.message).toBe("Pick a year between 2026 and 2032.");
    }
  });

  it("dedupes interests case-insensitively, keeping the first spelling (US-03 AC1)", () => {
    expect(schema.parse({ interests: ["Chess", " chess ", "Hiking", "CHESS"] })).toEqual({
      interests: ["Chess", "Hiking"],
    });
  });

  it("accepts 5 interests, and 6 that collapse to 5 after dedupe (US-03 AC1)", () => {
    const five = ["a", "b", "c", "d", "x".repeat(24)];
    expect(schema.parse({ interests: five }).interests).toEqual(five);
    expect(schema.parse({ interests: [...five, "A"] }).interests).toEqual(five);
  });

  it("rejects 6 distinct interests with Pick up to 5 interests. (US-03 AC1)", () => {
    const issues = issuesFor({ interests: ["a", "b", "c", "d", "e", "f"] });
    expect(issues[0]?.path[0]).toBe("interests");
    expect(issues.map((issue) => issue.message)).toContain("Pick up to 5 interests.");
  });

  it("rejects an empty, 25-character or non-string interest (US-03 AC1)", () => {
    for (const interests of [["  "], ["x".repeat(25)], [5]]) {
      expect(issuesFor({ interests })[0]?.path[0]).toBe("interests");
    }
  });

  it("rejects a raw interests array longer than 20 even if it dedupes to one tag (security)", () => {
    expect(schema.safeParse({ interests: Array.from({ length: 21 }, () => "a") }).success).toBe(false);
    expect(schema.safeParse({ interests: Array.from({ length: 20 }, () => "a") }).success).toBe(true);
  });
});

describe("updateProfileSchemaFor: hardening (security)", () => {
  it("rejects control characters in name, major and interests", () => {
    for (const input of [
      { name: "Ada\u0000" },
      { name: "Ada\nLovelace" },
      { major: "Math\u0007s" },
      { interests: ["Ch\u001bess"] },
    ]) {
      issuesFor(input);
    }
  });

  it("rejects bidi overrides, zero-width, BOM and C1 control characters used for spoofing", () => {
    for (const input of [
      { name: "Ada\u202Eecalevol" },
      { name: "Ad\u200Ba" },
      { major: "\uFEFFMath" },
      { interests: ["Chess\u2066"] },
      { name: "Ada\u0085" },
    ]) {
      issuesFor(input);
    }
  });

  it("normalizes compatibility forms before deduplicating interests (NFKC)", () => {
    // Fullwidth "Ｃｈｅｓｓ" is the same tag as "Chess" once normalized.
    expect(schema.parse({ interests: ["Chess", "\uFF23\uFF48\uFF45\uFF53\uFF53"] })).toEqual({ interests: ["Chess"] });
    expect(schema.parse({ name: "\uFF21da" })).toEqual({ name: "Ada" });
  });

  it("rejects unknown keys such as email, role, status, id and passwordHash", () => {
    for (const key of ["email", "role", "status", "id", "passwordHash"]) {
      issuesFor({ name: "Ada", [key]: "x" });
    }
  });
});

// Persian "می\u200Cخواهم": U+200C ZERO WIDTH NON-JOINER between می and خواهم
const PERSIAN_ZWNJ = "می\u200Cخواهم";
// Devanagari "क्\u200Dष": KA + VIRAMA + U+200D ZERO WIDTH JOINER + SSA
const DEVANAGARI_ZWJ = "क्\u200Dष";
// "👩\u200D💻": U+1F469 WOMAN + U+200D ZWJ + U+1F4BB PERSONAL COMPUTER
const TECHNOLOGIST_ZWJ = "\u{1F469}\u200D\u{1F4BB}";

describe("updateProfileSchemaFor: joiners in real names and tags (US-03 AC1, #41 review)", () => {
  it("accepts a Persian name with ZWNJ unchanged (US-03 AC1, #41 review)", () => {
    expect(schema.parse({ name: PERSIAN_ZWNJ })).toEqual({ name: PERSIAN_ZWNJ });
  });

  it("accepts a Devanagari name with ZWJ unchanged (US-03 AC1, #41 review)", () => {
    expect(schema.parse({ name: DEVANAGARI_ZWJ })).toEqual({ name: DEVANAGARI_ZWJ });
  });

  it("accepts a major with ZWNJ unchanged (US-03 AC1, #41 review)", () => {
    // "Persian می\u200Cخواهم Studies": U+200C ZWNJ inside the Persian word
    const major = `Persian ${PERSIAN_ZWNJ} Studies`;
    expect(schema.parse({ major })).toEqual({ major });
  });

  it("accepts an emoji ZWJ sequence as an interest unchanged (US-03 AC1, #41 review)", () => {
    expect(schema.parse({ interests: [TECHNOLOGIST_ZWJ] })).toEqual({ interests: [TECHNOLOGIST_ZWJ] });
  });

  it("still rejects RLO, LRI, ZWSP, RLM, BOM and line feed in the name with Remove line breaks and special characters. (US-03 AC1, #41 review)", () => {
    for (const char of [
      "\u202E", // U+202E RIGHT-TO-LEFT OVERRIDE
      "\u2066", // U+2066 LEFT-TO-RIGHT ISOLATE
      "\u200B", // U+200B ZERO WIDTH SPACE
      "\u200F", // U+200F RIGHT-TO-LEFT MARK
      "\uFEFF", // U+FEFF BYTE ORDER MARK
      "\n", // U+000A LINE FEED
    ]) {
      const [issue] = issuesFor({ name: `Ali${char}ce` });
      expect(issue?.path).toEqual(["name"]);
      expect(issue?.message).toBe("Remove line breaks and special characters.");
    }
  });

  it("rejects a name made only of joiners and spaces with Add your name. (US-03 AC1, #41 review)", () => {
    for (const name of [
      "\u200C", // U+200C ZWNJ alone
      "\u200D\u200C", // U+200D ZWJ + U+200C ZWNJ
      " \u200D ", // space + U+200D ZWJ + space
    ]) {
      const [issue] = issuesFor({ name });
      expect(issue?.path).toEqual(["name"]);
      expect(issue?.message).toBe("Add your name.");
    }
  });

  it("rejects an interest made only of a joiner with Interests can't be empty. (US-03 AC1, #41 review)", () => {
    // U+200D ZWJ alone
    const issues = issuesFor({ interests: ["\u200D"] });
    expect(issues[0]?.path[0]).toBe("interests");
    expect(issues.map((issue) => issue.message)).toContain("Interests can't be empty.");
  });

  it("clears a major made only of a joiner to null, like an empty major (US-03 AC1, #41 review)", () => {
    // U+200C ZWNJ alone
    expect(schema.parse({ major: "\u200C" })).toEqual({ major: null });
  });

  it("trims leading and trailing joiners but keeps interior ones (US-03 AC1, #41 review)", () => {
    // U+200C ZWNJ before and U+200D ZWJ after "Ada"
    expect(schema.parse({ name: "\u200CAda\u200D" })).toEqual({ name: "Ada" });
    // Leading U+200D ZWJ and trailing U+200C ZWNJ around a name whose interior ZWNJ must survive
    expect(schema.parse({ name: `\u200D${PERSIAN_ZWNJ}\u200C` })).toEqual({ name: PERSIAN_ZWNJ });
  });

  it("still NFKC-normalizes a fullwidth name (US-03 AC1, #41 review)", () => {
    // "Ａｄａ": U+FF21 FULLWIDTH A + U+FF44 FULLWIDTH d + U+FF41 FULLWIDTH a
    expect(schema.parse({ name: "Ａｄａ" })).toEqual({ name: "Ada" });
  });
});

describe("updateProfileSchema", () => {
  it("uses the current UTC year as the start of the window (US-03 AC1)", () => {
    const year = new Date().getUTCFullYear();
    expect(updateProfileSchema.safeParse({ gradYear: year }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ gradYear: year + 6 }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ gradYear: year - 1 }).success).toBe(false);
  });
});
