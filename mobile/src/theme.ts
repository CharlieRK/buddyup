// Design tokens from AGENTS.md §5.2, shared with the web app (src/app/globals.css). Keep the two in
// sync: change a value in both places and in AGENTS.md.

export type Palette = {
  bg: string;
  surface: string;
  surface2: string;
  ink: string;
  muted: string;
  line: string;
  primary: string;
  primarySoft: string;
  primaryInk: string;
  sun: string;
  sunInk: string;
  ok: string;
  okSoft: string;
  danger: string;
  dangerSoft: string;
};

export const colors: { light: Palette; dark: Palette } = {
  light: {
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
  },
  dark: {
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
  },
};

// Dark mode follows the system setting, like the web app (prefers-color-scheme).
export function getTheme(scheme: string | null | undefined): Palette {
  return scheme === "dark" ? colors.dark : colors.light;
}
