"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { z } from "zod";
import { InterestTagInput } from "@/components/profile/InterestTagInput";
import { ProfileCard } from "@/components/profile/ProfileCard";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { saveProfile, type ProfileFormInput } from "@/lib/profile/client";
import type { MyProfile } from "@/lib/services/users";
import { GRAD_YEAR_SPAN, PROFILE_MAJOR_MAX_LENGTH, PROFILE_NAME_MAX_LENGTH, updateProfileSchemaFor } from "@/lib/validation/users";

type FieldErrors = Partial<Record<"name" | "major" | "gradYear" | "interests", string>>;

const TOAST_MS = 2500;
const SAVE_FAILED = "Couldn't save your profile. Try again.";

function firstErrors(fields: Record<string, string[] | undefined>): FieldErrors {
  const pick = (key: keyof FieldErrors) => fields[key]?.[0];
  const errors: FieldErrors = {};
  for (const key of ["name", "major", "gradYear", "interests"] as const) {
    const message = pick(key);
    if (message) errors[key] = message;
  }
  return errors;
}

function yearOptions(current: number | null): number[] {
  const start = new Date().getUTCFullYear();
  const years = Array.from({ length: GRAD_YEAR_SPAN + 1 }, (_, index) => start + index);
  // Keep a stored year that has since left the window visible; saving it shows the range error.
  return current !== null && !years.includes(current) ? [current, ...years] : years;
}

export function ProfileEditor({ initialProfile }: { initialProfile: MyProfile }) {
  const [profile, setProfile] = useState(initialProfile);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileFormInput>(initialProfile);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const yearId = useId();
  const yearErrorId = `${yearId}-error`;

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  function open() {
    setForm({ name: profile.name, major: profile.major, gradYear: profile.gradYear, interests: profile.interests });
    setErrors({});
    setFailure(null);
    setEditing(true);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setFailure(null);

    // Same shared schema as the API, so the user sees the server's rules before sending.
    const parsed = updateProfileSchemaFor(new Date().getUTCFullYear()).safeParse(form);
    if (!parsed.success) {
      setErrors(firstErrors(z.flattenError(parsed.error).fieldErrors));
      return;
    }
    setErrors({});
    setSaving(true);
    const result = await saveProfile({
      name: parsed.data.name ?? form.name,
      major: parsed.data.major ?? null,
      gradYear: parsed.data.gradYear ?? null,
      interests: parsed.data.interests ?? [],
    });
    setSaving(false);

    if (result.ok) {
      setProfile(result.profile);
      setEditing(false);
      setToast("Profile saved");
      return;
    }
    const fieldErrors = result.fields ? firstErrors(result.fields) : {};
    if (Object.keys(fieldErrors).length > 0) setErrors(fieldErrors);
    else setFailure(SAVE_FAILED);
  }

  return (
    <>
      {editing ? (
        <form noValidate onSubmit={onSubmit} aria-label="Edit profile" className="flex flex-col gap-4">
          <Field
            label="Display name"
            name="name"
            value={form.name}
            maxLength={PROFILE_NAME_MAX_LENGTH}
            autoComplete="name"
            error={errors.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
          <Field
            label="Major"
            name="major"
            value={form.major ?? ""}
            maxLength={PROFILE_MAJOR_MAX_LENGTH}
            error={errors.major}
            onChange={(event) => setForm({ ...form, major: event.target.value })}
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor={yearId} className="font-bold text-ink">
              Graduation year
            </label>
            <select
              id={yearId}
              value={form.gradYear ?? ""}
              aria-invalid={errors.gradYear ? true : undefined}
              aria-describedby={errors.gradYear ? yearErrorId : undefined}
              onChange={(event) =>
                setForm({ ...form, gradYear: event.target.value === "" ? null : Number(event.target.value) })
              }
              className={`min-h-11 rounded-xl border-[1.5px] bg-surface px-3 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${errors.gradYear ? "border-danger" : "border-line"}`}
            >
              <option value="">Not set</option>
              {yearOptions(form.gradYear).map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
            {errors.gradYear ? (
              <p id={yearErrorId} role="alert" className="text-sm font-bold text-danger">
                {errors.gradYear}
              </p>
            ) : null}
          </div>
          <InterestTagInput
            value={form.interests}
            error={errors.interests}
            onChange={(interests) => setForm({ ...form, interests })}
          />
          {failure ? (
            <p role="alert" className="font-bold text-danger">
              {failure}
            </p>
          ) : null}
          <div className="flex flex-col gap-2">
            <Button type="submit" loading={saving}>
              Save profile
            </Button>
            <Button variant="secondary" onClick={() => setEditing(false)} disabled={saving}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-6">
          <ProfileCard profile={profile} />
          <Button variant="secondary" onClick={open} className="w-full bg-surface-2">
            Edit profile
          </Button>
        </div>
      )}
      <div aria-live="polite" className="fixed inset-x-0 bottom-6 flex justify-center px-4">
        {toast ? (
          <p role="status" className="rounded-xl bg-ink px-5 py-3 font-bold text-surface">
            {toast}
          </p>
        ) : null}
      </div>
    </>
  );
}
