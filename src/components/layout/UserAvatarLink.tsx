import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { initials } from "@/lib/text/initials";

// Reads the session, so TopNav renders it inside its own <Suspense> (Cache Components).
export async function UserAvatarLink() {
  const user = await getCurrentUser();
  if (!user) return null;

  return (
    <Link
      href="/profile"
      aria-label="Your profile"
      className="grid size-11 place-items-center rounded-full bg-primary-soft text-[15px] font-bold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <span aria-hidden="true">{initials(user.name)}</span>
    </Link>
  );
}
