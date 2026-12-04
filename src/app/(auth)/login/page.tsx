import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:py-16">
      <section className="w-full max-w-[460px] rounded-[20px] border-[1.5px] border-line bg-surface p-6 sm:p-9">
        <h1 className="text-3xl font-extrabold text-ink sm:text-4xl">Welcome back</h1>
        <p className="mt-3 text-lg text-muted">Log in with your school email.</p>
        {/* LoginForm reads the callbackUrl search param, which is request-time data. */}
        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
      </section>
    </main>
  );
}
