"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/Button";
import { INTEREST_MAX_LENGTH, MAX_INTERESTS } from "@/lib/validation/users";

type InterestTagInputProps = {
  value: string[];
  onChange: (next: string[]) => void;
  error?: string;
};

export function InterestTagInput({ value, onChange, error }: InterestTagInputProps) {
  const id = useId();
  const countId = `${id}-count`;
  const errorId = `${id}-error`;
  const [text, setText] = useState("");
  const full = value.length >= MAX_INTERESTS;

  function add() {
    const tag = text.trim();
    const duplicate = value.some((existing) => existing.toLowerCase() === tag.toLowerCase());
    if (tag === "" || duplicate || full) return;
    onChange([...value, tag]);
    setText("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    // Enter adds a tag; it must not submit the surrounding profile form.
    event.preventDefault();
    add();
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-bold text-ink">
        Interests
      </label>
      {value.length > 0 ? (
        <ul aria-label="Your interests" className="flex flex-wrap gap-2">
          {value.map((tag) => (
            <li key={tag} className="flex items-center gap-1 rounded-full bg-primary-soft pl-4 font-bold text-primary">
              {tag}
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                onClick={() => onChange(value.filter((existing) => existing !== tag))}
                className="flex size-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          value={text}
          maxLength={INTEREST_MAX_LENGTH}
          disabled={full}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          aria-invalid={error ? true : undefined}
          aria-describedby={[countId, error ? errorId : null].filter(Boolean).join(" ")}
          className={`min-h-11 flex-1 rounded-xl border-[1.5px] bg-surface px-3 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${error ? "border-danger" : "border-line"}`}
        />
        <Button variant="secondary" onClick={add} disabled={full}>
          Add interest
        </Button>
      </div>
      <p id={countId} className="text-sm text-muted">
        {value.length} of {MAX_INTERESTS}
      </p>
      {error ? (
        <p id={errorId} role="alert" className="text-sm font-bold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
