import { SignupForm } from "@/components/auth/SignupForm";

export default function SignupPage() {
  return (
    <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:py-16">
      <section className="w-full max-w-[460px] rounded-[20px] border-[1.5px] border-line bg-surface p-6 sm:p-9">
        <h1 className="text-3xl font-extrabold text-ink sm:text-4xl">Create your account</h1>
        <p className="mt-3 text-lg text-muted">
          Use your @northeastern.edu email so other students know you’re one of them.
        </p>
        <SignupForm />
      </section>
    </main>
  );
}
