"use client";

import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { ActivityPreviewCard } from "@/components/activities/ActivityPreviewCard";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { CATEGORIES, CATEGORY_VALUES } from "@/lib/constants/categories";
import { MAX_CAPACITY, MIN_CAPACITY } from "@/lib/validation/activity";
import {
  apiFieldsToFormErrors,
  combineDateAndTime,
  validateActivityForm,
  type ActivityFormErrors,
  type ActivityFormField,
  type ActivityFormValues,
} from "@/lib/validation/activity-form";

const INITIAL_VALUES: ActivityFormValues = {
  category: "SPORTS", // Pre-selected in the mockup.
  title: "",
  description: "",
  date: "",
  time: "18:00",
  location: "",
  capacity: 4,
};

const GENERIC_ERROR = "Something went wrong. Try again.";
const SIGN_IN_ERROR = "Sign in to post an activity.";

const createdSchema = z.object({ data: z.object({ id: z.string() }) });
const failureSchema = z.object({
  error: z.object({ fields: z.record(z.string(), z.array(z.string())).optional() }),
});

const TEXTAREA_CLASSES =
  "rounded-xl border-[1.5px] bg-surface px-3 py-2 text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export function CreateActivityForm() {
  const router = useRouter();
  const { show } = useToast();
  const detailsId = useId();
  const [values, setValues] = useState<ActivityFormValues>(INITIAL_VALUES);
  const [errors, setErrors] = useState<ActivityFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const posted = useRef(false);
  const visible = useRef(false);

  function resetForm() {
    posted.current = false;
    setValues(INITIAL_VALUES);
    setErrors({});
    setFormError(null);
    setSubmitting(false);
  }

  // With cacheComponents, Next.js hides this page with <Activity> on navigation instead of
  // unmounting it, so its state would come back on the next visit (#66). Start fresh after a
  // successful post, but keep an unposted draft. The cleanup runs when the page is hidden, so the
  // button stays disabled until then and a second click can't post a duplicate.
  useLayoutEffect(() => {
    visible.current = true;
    return () => {
      visible.current = false;
      if (posted.current) resetForm();
    };
  }, []);

  function update<K extends keyof ActivityFormValues>(key: K, value: ActivityFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    // Editing a field clears its own error; the date and time also share the start time error.
    if (key === "date" || key === "time") {
      setErrors((current) => ({ ...current, [key]: undefined, startTime: undefined }));
      return;
    }
    setErrors((current) => ({ ...current, [key as ActivityFormField]: undefined }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setFormError(null);
    const result = validateActivityForm(values);
    if (!result.success) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);

    try {
      const response = await fetch("/api/v1/activities", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(result.data),
      });
      const body: unknown = await response.json().catch(() => null);

      const createdBody = createdSchema.safeParse(body);
      if (response.status === 201 && createdBody.success) {
        show("Activity posted");
        // If the host already left while the request was in flight, the cleanup has run: reset now.
        if (visible.current) posted.current = true;
        else resetForm();
        router.push(`/activities/${createdBody.data.data.id}`);
        // Stay disabled: the page is about to change, and a second click would post a duplicate.
        return;
      }

      if (response.status === 401) {
        setFormError(SIGN_IN_ERROR);
      } else {
        const fieldErrors = apiFieldsToFormErrors(failureSchema.safeParse(body).data?.error.fields);
        if (response.status === 400 && Object.keys(fieldErrors).length > 0) setErrors(fieldErrors);
        else setFormError(GENERIC_ERROR);
      }
    } catch {
      setFormError(GENERIC_ERROR);
    }
    setSubmitting(false);
  }

  const startTime = combineDateAndTime(values.date, values.time);

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:items-start lg:gap-12">
      <div className="order-1 lg:order-2 lg:sticky lg:top-6">
        <ActivityPreviewCard
          category={values.category}
          title={values.title}
          startTime={startTime}
          location={values.location}
          capacity={values.capacity}
        />
      </div>

      <form noValidate onSubmit={onSubmit} className="order-2 flex flex-col gap-6 lg:order-1">
        <fieldset
          aria-describedby={errors.category ? `${detailsId}-category-error` : undefined}
          className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
        >
          <legend className="mb-2 p-0 font-bold text-ink">Category</legend>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_VALUES.map((category) => (
              <Chip
                key={category}
                label={CATEGORIES[category].label}
                color={CATEGORIES[category].color}
                selected={values.category === category}
                onClick={() => update("category", category)}
              />
            ))}
          </div>
          {errors.category ? (
            <p id={`${detailsId}-category-error`} role="alert" className="text-sm font-bold text-danger">
              {errors.category}
            </p>
          ) : null}
        </fieldset>

        <Field
          label="What are you doing?"
          name="title"
          placeholder="Pickup soccer, study session, ramen run…"
          value={values.title}
          onChange={(event) => update("title", event.target.value)}
          error={errors.title}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Date"
            name="date"
            type="date"
            value={values.date}
            onChange={(event) => update("date", event.target.value)}
            error={errors.date}
          />
          <Field
            label="Time"
            name="time"
            type="time"
            value={values.time}
            onChange={(event) => update("time", event.target.value)}
            error={errors.time ?? errors.startTime}
          />
        </div>

        <Field
          label="Where"
          name="location"
          placeholder="Rec center, library, café…"
          value={values.location}
          onChange={(event) => update("location", event.target.value)}
          error={errors.location}
        />

        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className="mb-2 p-0 font-bold text-ink">How many people, including you?</legend>
          <div className="flex items-center gap-4">
            <Button
              variant="secondary"
              aria-label="Decrease capacity"
              className="min-w-11 text-xl"
              disabled={values.capacity <= MIN_CAPACITY}
              onClick={() => update("capacity", Math.max(MIN_CAPACITY, values.capacity - 1))}
            >
              −
            </Button>
            <span aria-live="polite" className="min-w-8 text-center text-3xl font-extrabold text-ink font-heading">
              {values.capacity}
            </span>
            <Button
              variant="secondary"
              aria-label="Increase capacity"
              className="min-w-11 text-xl"
              disabled={values.capacity >= MAX_CAPACITY}
              onClick={() => update("capacity", Math.min(MAX_CAPACITY, values.capacity + 1))}
            >
              +
            </Button>
            <span className="text-muted">
              {MIN_CAPACITY} to {MAX_CAPACITY} people
            </span>
          </div>
          {errors.capacity ? (
            <p role="alert" className="text-sm font-bold text-danger">
              {errors.capacity}
            </p>
          ) : null}
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={detailsId} className="font-bold text-ink">
            Details (optional)
          </label>
          <textarea
            id={detailsId}
            name="description"
            rows={4}
            placeholder="Skill level, what to bring, where exactly to meet"
            value={values.description}
            onChange={(event) => update("description", event.target.value)}
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={errors.description ? `${detailsId}-error` : undefined}
            className={`${TEXTAREA_CLASSES} ${errors.description ? "border-danger" : "border-line"}`}
          />
          {errors.description ? (
            <p id={`${detailsId}-error`} role="alert" className="text-sm font-bold text-danger">
              {errors.description}
            </p>
          ) : null}
        </div>

        {formError ? (
          <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 font-bold text-danger">
            {formError}
          </p>
        ) : null}

        <Button type="submit" loading={submitting} className="w-full sm:w-auto sm:self-start">
          Post activity
        </Button>
      </form>
    </div>
  );
}
