"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { signupSchema } from "@/lib/validation/auth";

type FieldName = "name" | "email" | "password";
type FieldErrors = Partial<Record<FieldName, string>>;

const GENERIC_ERROR = "Something went wrong. Try again.";
const SIGN_IN_FAILED =
  "Your account was created, but we couldn't sign you in. Log in to continue.";

function firstMessages(fields: Record<string, string[] | undefined>): FieldErrors {
  const errors: FieldErrors = {};
  for (const name of ["name", "email", "password"] as const) {
    const message = fields[name]?.[0];
    if (message) errors[name] = message;
  }
  return errors;
}

// Server field errors arrive as { error: { fields: { email: ["..."] } } }.
async function readServerFields(response: Response): Promise<FieldErrors> {
  try {
    const body: unknown = await response.json();
    const fields = z
      .object({ error: z.object({ fields: z.record(z.string(), z.array(z.string())) }) })
      .safeParse(body);
    return fields.success ? firstMessages(fields.data.error.fields) : {};
  } catch {
    return {};
  }
}

export function SignupForm() {
  const router = useRouter();
  const [values, setValues] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // True once the account exists but automatic sign-in failed: don't send another sign-up.
  const [accountCreated, setAccountCreated] = useState(false);

  function update(name: FieldName, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || accountCreated) return;

    setErrors({});
    setFormError(null);

    // The same schema the server uses (AGENTS.md section 2.2).
    const parsed = signupSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(firstMessages(z.flattenError(parsed.error).fieldErrors));
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/v1/auth/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (response.status !== 201) {
        const serverErrors = response.status === 409 ? await readServerFields(response) : {};
        if (Object.keys(serverErrors).length > 0) setErrors(serverErrors);
        else setFormError(GENERIC_ERROR);
        return;
      }

      // The account exists from here on. Only go to profile setup if sign-in really worked.
      let signedIn = false;
      try {
        const result = await signIn("credentials", {
          email: parsed.data.email,
          password: parsed.data.password,
          redirect: false,
        });
        signedIn = result?.ok === true && !result.error;
      } catch {
        signedIn = false;
      }

      if (signedIn) {
        router.push("/profile");
        return;
      }
      setAccountCreated(true);
      setFormError(SIGN_IN_FAILED);
    } catch {
      setFormError(GENERIC_ERROR);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-7 flex flex-col gap-5">
      <Field
        label="Name"
        name="name"
        autoComplete="name"
        placeholder="Your name"
        value={values.name}
        onChange={(event) => update("name", event.target.value)}
        error={errors.name}
      />
      <Field
        label="School email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@northeastern.edu"
        value={values.email}
        onChange={(event) => update("email", event.target.value)}
        error={errors.email}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        placeholder="At least 8 characters"
        value={values.password}
        onChange={(event) => update("password", event.target.value)}
        error={errors.password}
      />

      {formError ? (
        <p role="alert" className="font-bold text-danger">
          {formError}
        </p>
      ) : null}

      <Button type="submit" loading={submitting} disabled={accountCreated} className="w-full">
        Create account
      </Button>

      <p className="text-center text-muted">
        Already have an account?{" "}
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center font-bold text-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Log in
        </Link>
      </p>
    </form>
  );
}
