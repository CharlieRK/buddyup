import Link from "next/link";
import { Suspense } from "react";
import { HeroSeatGrid } from "@/components/landing/HeroSeatGrid";
import { SignedInRedirect } from "@/components/landing/SignedInRedirect";
import { PublicHeader } from "@/components/layout/PublicHeader";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const STEPS = [
  { title: "Post what you’re doing", text: "A title, a time, a place, and how many people you want." },
  { title: "Students ask to join", text: "You see who they are and choose who comes along." },
  { title: "Meet up", text: "Sort out the details in the group chat, then go." },
] as const;

// Landing page (#54, mockup 01-landing.png). Static; only the signed-in redirect reads the session.
export default function Home() {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-bg text-ink">
      <PublicHeader />
      <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 pb-16 sm:px-6">
        <section className="grid items-center gap-10 py-10 sm:py-14 lg:grid-cols-[1.1fr_1fr] lg:gap-14 lg:pb-16">
          <div>
            <h1 className="mb-5 font-heading text-[40px] leading-[1.02] font-extrabold sm:text-[56px] lg:text-[68px] lg:leading-[0.98]">
              Got a plan? Find people to do it with.
            </h1>
            <p className="mb-8 max-w-[34ch] text-lg text-muted sm:text-xl">
              Post anything from a pickup game to a ramen run and see who’s in. Only Northeastern students can join.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/signup"
                className={`inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-6 font-bold text-primary-ink hover:opacity-90 ${FOCUS}`}
              >
                Sign up with school email
              </Link>
              <Link
                href="/explore"
                className={`inline-flex min-h-12 items-center justify-center rounded-xl bg-surface-2 px-6 font-bold text-ink hover:bg-line ${FOCUS}`}
              >
                Browse activities
              </Link>
            </div>
          </div>
          <HeroSeatGrid />
        </section>

        <section aria-labelledby="how-it-works" className="border-t border-line pt-10">
          <h2 id="how-it-works" className="sr-only">
            How it works
          </h2>
          <ol className="grid gap-8 sm:grid-cols-3 sm:gap-5">
            {STEPS.map((step, index) => (
              <li key={step.title}>
                <span aria-hidden="true" className="font-heading text-lg font-extrabold text-primary">
                  {index + 1}
                </span>
                <h3 className="mt-2 mb-1.5 font-heading text-xl font-bold">{step.title}</h3>
                <p className="text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
      <Suspense fallback={null}>
        <SignedInRedirect />
      </Suspense>
    </div>
  );
}
