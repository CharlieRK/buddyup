"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { safeCallbackUrl } from "@/lib/auth/route-protection";
import { loginSchema } from "@/lib/validation/auth";

type FieldErrors = { email?: string; password?: string };

// One message for an unknown email and a wrong password, so the form never says which was wrong.
const INCORRECT = "Email or password is incorrect.";
const SUSPENDED = "This account is suspended. Contact the BuddyUp team.";
const RATE_LIMITED = "Too many attempts. Try again in a few minutes.";
const GENERIC_ERROR = "Something went wrong. Try again.";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [values, setValues] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setErrors({});
    setFormError(null);

    const missing: FieldErrors = {};
    if (values.email.trim() === "") missing.email = "Enter your school email.";
    if (values.password === "") missing.password = "Enter your password.";
    if (missing.email || missing.password) {
      setErrors(missing);
      return;
    }

    // A malformed email can never match an account: skip the request, same generic message.
    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      setFormError(INCORRECT);
      return;
    }

    setSubmitting(true);
    try {
      const result = await signIn("credentials", {
        email: parsed.data.email,
        password: parsed.data.password,
        redirect: false,
      });

      if (result?.ok === true && !result.error) {
        // callbackUrl comes from the query string, so only a safe same-site path is followed.
        router.push(safeCallbackUrl(searchParams?.get("callbackUrl")));
        router.refresh();
        return;
      }
      if (result?.code === "account_suspended") setFormError(SUSPENDED);
      else if (result?.code === "rate_limited" || result?.status === 429) setFormError(RATE_LIMITED);
      else setFormError(INCORRECT);
    } catch {
      setFormError(GENERIC_ERROR);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-7 flex flex-col gap-5">
      <Field
        label="School email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@northeastern.edu"
        value={values.email}
        onChange={(event) => setValues((current) => ({ ...current, email: event.target.value }))}
        error={errors.email}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        value={values.password}
        onChange={(event) => setValues((current) => ({ ...current, password: event.target.value }))}
        error={errors.password}
      />

      {formError ? (
        <p role="alert" className="font-bold text-danger">
          {formError}
        </p>
      ) : null}

      <Button type="submit" loading={submitting} className="w-full">
        Log in
      </Button>

      <p className="text-center text-muted">
        New to BuddyUp?{" "}
        <Link
          href="/signup"
          className="inline-flex min-h-11 items-center font-bold text-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Sign up
        </Link>
      </p>
    </form>
  );
}
