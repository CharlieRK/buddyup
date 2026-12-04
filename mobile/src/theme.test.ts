import { colors, getTheme } from "~/theme";

// Values from AGENTS.md §5.2, so the app and the web share one palette.
describe("theme tokens (#30)", () => {
  it("matches the light palette from AGENTS.md", () => {
    expect(colors.light).toEqual({
      bg: "#F2F5FA",
      surface: "#FFFFFF",
      surface2: "#EBF0F8",
      ink: "#14213D",
      muted: "#56627D",
      line: "#D3DAE8",
      primary: "#2F5BEA",
      primarySoft: "#E4EBFF",
      primaryInk: "#FFFFFF",
      sun: "#FFC93C",
      sunInk: "#3A2A00",
      ok: "#147A52",
      okSoft: "#DDF3EA",
      danger: "#B8283F",
      dangerSoft: "#FBE3E7",
    });
  });

  it("matches the dark palette from AGENTS.md", () => {
    expect(colors.dark).toEqual({
      bg: "#0C1220",
      surface: "#151E33",
      surface2: "#1C2742",
      ink: "#E9EEF8",
      muted: "#A1ACC6",
      line: "#2C3858",
      primary: "#7D98FF",
      primarySoft: "#22305A",
      primaryInk: "#0C1220",
      sun: "#FFD25E",
      sunInk: "#2A1F00",
      ok: "#4BCB94",
      okSoft: "#173B2E",
      danger: "#FF7A8F",
      dangerSoft: "#43202A",
    });
  });

  it("picks the palette from the color scheme and defaults to light", () => {
    expect(getTheme("dark")).toBe(colors.dark);
    expect(getTheme("light")).toBe(colors.light);
    expect(getTheme(null)).toBe(colors.light);
  });
});
