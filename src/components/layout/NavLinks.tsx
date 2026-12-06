"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavSection = "explore" | "mine";

const LINKS: { section: NavSection; href: string; label: string }[] = [
  { section: "explore", href: "/explore", label: "Explore" },
  { section: "mine", href: "/me/activities", label: "My activities" },
];

// Same mapping as the mockup: an activity's page belongs to Explore, but managing its requests
// is the host's own work, so it belongs to My activities. Create activity has its own button.
export function currentSection(pathname: string): NavSection | null {
  if (pathname === "/explore" || pathname.startsWith("/explore/")) return "explore";
  if (pathname === "/me/activities" || pathname.startsWith("/me/activities/")) return "mine";

  const match = /^\/activities\/([^/]+)(\/.*)?$/.exec(pathname);
  if (!match || match[1] === "new") return null;
  return match[2]?.startsWith("/requests") ? "mine" : "explore";
}

export function NavLinks({ className = "" }: { className?: string }) {
  return <NavLinkList className={className} current={currentSection(usePathname())} />;
}

// Also the Suspense fallback in TopNav: while a route with an unknown dynamic param is
// prerendered, usePathname() suspends, so the links render with no current page until it resolves.
export function NavLinkList({ className = "", current }: { className?: string; current: NavSection | null }) {
  return (
    <nav aria-label="Main" className={className}>
      <ul className="flex gap-1">
        {LINKS.map(({ section, href, label }) => {
          const isCurrent = section === current;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={isCurrent ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-[10px] px-3.5 font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${isCurrent ? "bg-surface-2 text-ink" : "text-muted hover:text-ink"}`}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
