import { describe, expect, it } from "vitest";
import { initials } from "@/lib/text/initials";

describe("initials", () => {
  it.each([
    ["Haoran Lyu", "HL"],
    ["Leo", "L"],
    ["  mia   van chen ", "MC"],
  ])("turns %j into %j", (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});
