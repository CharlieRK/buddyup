import { useId, type ChangeEvent } from "react";

type TextAreaFieldProps = {
  label: string;
  name: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLTextAreaElement>) => void;
  hint?: string;
  error?: string;
  maxLength?: number;
  rows?: number;
  disabled?: boolean;
};

export function TextAreaField({
  label,
  name,
  value,
  onChange,
  hint,
  error,
  maxLength,
  rows = 3,
  disabled,
}: TextAreaFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const countId = `${id}-count`;
  const errorId = `${id}-error`;
  const describedBy = [
    hint ? hintId : null,
    maxLength !== undefined ? countId : null,
    error ? errorId : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-bold text-ink">
        {label}
      </label>
      <textarea
        id={id}
        name={name}
        value={value}
        onChange={onChange}
        rows={rows}
        maxLength={maxLength}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={`min-h-11 resize-y rounded-xl border-[1.5px] bg-surface px-3 py-2 text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${error ? "border-danger" : "border-line"}`}
      />
      {hint ? (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {maxLength !== undefined ? (
        <p id={countId} className="text-sm text-muted">
          {value.length}/{maxLength}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-sm font-bold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
