"use client";

export type NavSection = "explore" | "mine";

export function currentSection(pathname: string): NavSection | null {
  void pathname;
  throw new Error("not implemented");
}

export function NavLinks() {
  return null;
}
