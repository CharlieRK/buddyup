import Link from "next/link";
import { Suspense } from "react";
import { NavLinkList, NavLinks } from "@/components/layout/NavLinks";
import { UserAvatarLink } from "@/components/layout/UserAvatarLink";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const NAV_CLASS = "order-3 w-full pb-2 sm:order-2 sm:w-auto sm:flex-1 sm:pb-0";

// One row on desktop. On a phone the links wrap to a second row of tabs (the mockup hides them,
// which leaves no way to reach My activities), and Create activity shrinks to a "+" button.
export function TopNav() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface">
      <div className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-x-3 px-4 sm:flex-nowrap sm:gap-x-7 sm:px-6">
        <Link
          href="/explore"
          className={`order-1 inline-flex min-h-11 items-center gap-2 rounded-xl font-heading text-[23px] font-extrabold text-ink ${FOCUS}`}
        >
          <span aria-hidden="true" className="inline-flex gap-[3px]">
            <span className="size-[9px] rounded-full bg-primary" />
            <span className="size-[9px] rounded-full bg-primary" />
            <span className="size-[9px] rounded-full bg-sun" />
          </span>
          BuddyUp
        </Link>

        {/* usePathname() suspends while routes like /activities/[id]/requests prerender (Cache Components). */}
        <Suspense fallback={<NavLinkList className={NAV_CLASS} current={null} />}>
          <NavLinks className={NAV_CLASS} />
        </Suspense>

        <div className="order-2 ml-auto flex h-14 items-center gap-3 sm:order-3 sm:ml-0 sm:h-[68px]">
          <Link
            href="/activities/new"
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-primary font-bold text-primary-ink hover:opacity-90 sm:px-5 ${FOCUS}`}
          >
            <span aria-hidden="true" className="text-2xl leading-none sm:hidden">
              +
            </span>
            <span className="sr-only sm:not-sr-only">Create activity</span>
          </Link>
          <Suspense fallback={<span aria-hidden="true" className="size-11 rounded-full bg-surface-2" />}>
            <UserAvatarLink />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
