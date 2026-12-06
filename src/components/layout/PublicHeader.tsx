import Link from "next/link";
import { FOCUS_RING } from "@/components/ui/focus-ring";

// Header for signed-out pages (#54). The signed-in shell uses TopNav instead.
export function PublicHeader() {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex h-[68px] max-w-[1180px] items-center gap-3 px-4 sm:px-6">
        <Link
          href="/"
          className={`inline-flex min-h-11 items-center gap-2 rounded-xl shrink-0 font-heading text-xl font-extrabold sm:text-[23px] text-ink ${FOCUS_RING}`}
        >
          <span aria-hidden="true" className="inline-flex gap-[3px]">
            <span className="size-[9px] rounded-full bg-primary" />
            <span className="size-[9px] rounded-full bg-primary" />
            <span className="size-[9px] rounded-full bg-sun" />
          </span>
          BuddyUp
        </Link>
        <nav aria-label="Account" className="ml-auto flex items-center gap-2 sm:gap-3">
          <Link
            href="/login"
            className={`inline-flex min-h-11 items-center rounded-xl bg-surface-2 px-3.5 font-bold whitespace-nowrap text-ink hover:bg-line sm:px-5 ${FOCUS_RING}`}
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className={`inline-flex min-h-11 items-center rounded-xl bg-primary px-3.5 font-bold whitespace-nowrap text-primary-ink hover:opacity-90 sm:px-5 ${FOCUS_RING}`}
          >
            Sign up
          </Link>
        </nav>
      </div>
    </header>
  );
}
