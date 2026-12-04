// TODO(#30): stub for the red tests.
export type Palette = Record<string, string>;
export const colors: { light: Palette; dark: Palette } = { light: {}, dark: {} };
export function getTheme(scheme: string | null | undefined): Palette {
  void scheme;
  throw new Error("not implemented");
}
