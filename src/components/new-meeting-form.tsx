"use client";

import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { FormEvent } from "react";

import { createMeetingAction } from "@/app/actions";

interface NewMeetingFormProps {
  defaultDate?: string;
}

interface FormErrors {
  title?: string;
  date?: string;
  participants?: string;
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TITLE_LENGTH = 500;
const MAX_PARTICIPANTS = 100;
const MAX_PARTICIPANT_LENGTH = 200;

const INPUT_BASE_CLASSES =
  "w-full rounded-md border bg-paper px-3 py-2 text-sm text-ink placeholder:text-muted/60 transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-60 scheme-light dark:scheme-dark";

const LABEL_CLASSES = "block text-xs font-medium text-ink";

function getLocalToday(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

function parseParticipants(raw: string): string[] {
  const seen = new Set<string>();
  const participants: string[] = [];

  for (const entry of raw.split(",")) {
    const name = entry.trim();
    if (!name) {
      continue;
    }
    const key = name.toLocaleLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    participants.push(name);
  }

  return participants;
}

function friendlyError(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    const message = error.message.trim();
    if (message && message.length <= 160 && !message.includes("NEXT_")) {
      return message;
    }
  }
  return fallback;
}

export function NewMeetingForm({ defaultDate }: NewMeetingFormProps) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(defaultDate ?? getLocalToday());
  const [participantsText, setParticipantsText] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const participantsRef = useRef<HTMLInputElement>(null);

  function clearFieldError(field: keyof FormErrors): void {
    setErrors((previous) =>
      previous[field] ? { ...previous, [field]: undefined } : previous,
    );
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (pending) {
      return;
    }

    const trimmedTitle = title.trim();
    const trimmedDate = date.trim();
    const participants = parseParticipants(participantsText);

    const nextErrors: FormErrors = {};
    if (!trimmedTitle) {
      nextErrors.title = "Enter a title for the meeting.";
    } else if (trimmedTitle.length > MAX_TITLE_LENGTH) {
      nextErrors.title = `Keep the title under ${MAX_TITLE_LENGTH} characters.`;
    }
    if (trimmedDate && !isValidIsoDate(trimmedDate)) {
      nextErrors.date = "Use the date format YYYY-MM-DD.";
    }
    if (participants.length > MAX_PARTICIPANTS) {
      nextErrors.participants = `Add at most ${MAX_PARTICIPANTS} participants.`;
    } else if (
      participants.some((name) => name.length > MAX_PARTICIPANT_LENGTH)
    ) {
      nextErrors.participants = `Keep each participant name under ${MAX_PARTICIPANT_LENGTH} characters.`;
    }

    if (nextErrors.title || nextErrors.date || nextErrors.participants) {
      setErrors(nextErrors);
      setFormError(null);
      if (nextErrors.title) {
        titleRef.current?.focus();
      } else if (nextErrors.date) {
        dateRef.current?.focus();
      } else {
        participantsRef.current?.focus();
      }
      return;
    }

    setErrors({});
    setFormError(null);
    setPending(true);

    try {
      const meeting = await createMeetingAction({
        title: trimmedTitle,
        date: trimmedDate || undefined,
        participants: participants.length > 0 ? participants : undefined,
      });
      router.push(`/meetings/${meeting.id}`);
      router.refresh();
    } catch (caught) {
      setFormError(
        friendlyError(caught, "Could not create the meeting. Please try again."),
      );
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-busy={pending}
      className="rounded-lg border border-line bg-paper p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-sm font-medium text-ink">New meeting</h2>
        <p className="text-xs text-muted">
          Title required · date and participants optional
        </p>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="new-meeting-title" className={LABEL_CLASSES}>
            Title{" "}
            <span className="text-accent" aria-hidden="true">
              *
            </span>
          </label>
          <input
            ref={titleRef}
            id="new-meeting-title"
            name="title"
            type="text"
            required
            maxLength={MAX_TITLE_LENGTH}
            autoComplete="off"
            placeholder="e.g. Weekly product sync"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              clearFieldError("title");
            }}
            disabled={pending}
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={
              errors.title ? "new-meeting-title-error" : undefined
            }
            className={clsx(
              INPUT_BASE_CLASSES,
              errors.title ? "border-accent" : "border-line",
            )}
          />
          {errors.title ? (
            <p
              id="new-meeting-title-error"
              role="alert"
              className="mt-1.5 text-xs text-accent"
            >
              {errors.title}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="new-meeting-date" className={LABEL_CLASSES}>
            Date
          </label>
          <input
            ref={dateRef}
            id="new-meeting-date"
            name="date"
            type="date"
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              clearFieldError("date");
            }}
            disabled={pending}
            aria-invalid={errors.date ? true : undefined}
            aria-describedby={
              errors.date ? "new-meeting-date-error" : undefined
            }
            className={clsx(
              INPUT_BASE_CLASSES,
              errors.date ? "border-accent" : "border-line",
            )}
          />
          {errors.date ? (
            <p
              id="new-meeting-date-error"
              role="alert"
              className="mt-1.5 text-xs text-accent"
            >
              {errors.date}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="new-meeting-participants" className={LABEL_CLASSES}>
            Participants
          </label>
          <input
            ref={participantsRef}
            id="new-meeting-participants"
            name="participants"
            type="text"
            autoComplete="off"
            placeholder="Ada, Grace, Alan"
            value={participantsText}
            onChange={(event) => {
              setParticipantsText(event.target.value);
              clearFieldError("participants");
            }}
            disabled={pending}
            aria-invalid={errors.participants ? true : undefined}
            aria-describedby={
              errors.participants
                ? "new-meeting-participants-error"
                : "new-meeting-participants-hint"
            }
            className={clsx(
              INPUT_BASE_CLASSES,
              errors.participants ? "border-accent" : "border-line",
            )}
          />
          {errors.participants ? (
            <p
              id="new-meeting-participants-error"
              role="alert"
              className="mt-1.5 text-xs text-accent"
            >
              {errors.participants}
            </p>
          ) : (
            <p
              id="new-meeting-participants-hint"
              className="mt-1.5 text-xs text-muted"
            >
              Comma-separated names.
            </p>
          )}
        </div>
      </div>

      {formError ? (
        <p
          role="alert"
          className="mt-4 rounded-md border border-line px-3 py-2 text-sm text-accent"
        >
          {formError}
        </p>
      ) : null}

      <div className="mt-4 flex items-center justify-end">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center justify-center rounded-md bg-accent px-4 py-2 text-sm font-medium text-paper transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Creating…" : "Create meeting"}
        </button>
      </div>
    </form>
  );
}
