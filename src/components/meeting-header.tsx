"use client";

import { useRef, useState } from "react";
import type { FocusEvent, FormEvent, KeyboardEvent, ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { deleteMeetingAction, updateMeetingAction } from "@/app/actions";
import type { Meeting } from "@/types";

interface MeetingPatch {
  title?: string;
  date?: string;
  participants?: string[];
}

interface DraftState {
  title: string;
  date: string;
  participants: string;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

function parseParticipants(value: string): string[] {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return false;
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function validateDraft(draft: DraftState): string | null {
  const title = draft.title.trim();
  if (!title) return "Title is required.";
  if (title.length > 500) return "Title must be 500 characters or fewer.";

  const date = draft.date.trim();
  if (!isValidIsoDate(date)) {
    return "Date must be a valid date in YYYY-MM-DD format.";
  }

  const participants = parseParticipants(draft.participants);
  if (participants.length > 100) {
    return "List no more than 100 participants.";
  }
  if (participants.some((participant) => participant.length > 200)) {
    return "Participant names must be 200 characters or fewer.";
  }
  return null;
}

function formatDisplayDate(date: string): string {
  if (!isValidIsoDate(date)) return date;
  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

interface MeetingHeaderProps {
  meeting: Meeting;
  children?: ReactNode;
}

export function MeetingHeader({ meeting, children }: MeetingHeaderProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement | null>(null);
  const pendingRef = useRef(false);
  const deletingRef = useRef(false);
  const skipBlurSaveRef = useRef(false);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<DraftState>({
    title: meeting.title,
    date: meeting.date,
    participants: meeting.participants.join(", "),
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function resetDraft() {
    setDraft({
      title: meeting.title,
      date: meeting.date,
      participants: meeting.participants.join(", "),
    });
  }

  function startEditing() {
    resetDraft();
    skipBlurSaveRef.current = false;
    setError(null);
    setConfirmingDelete(false);
    setDeleteError(null);
    setEditing(true);
  }

  function cancelEditing() {
    skipBlurSaveRef.current = true;
    resetDraft();
    setError(null);
    setEditing(false);
  }

  function buildPatch(): MeetingPatch {
    const patch: MeetingPatch = {};
    const title = draft.title.trim();
    const date = draft.date.trim();
    const participants = parseParticipants(draft.participants);

    if (title !== meeting.title) patch.title = title;
    if (date !== meeting.date) patch.date = date;
    if (
      JSON.stringify(participants) !== JSON.stringify(meeting.participants)
    ) {
      patch.participants = participants;
    }
    return patch;
  }

  async function saveChanges(): Promise<void> {
    if (pendingRef.current) return;

    const validationError = validateDraft(draft);
    if (validationError) {
      setError(validationError);
      return;
    }

    const patch = buildPatch();
    if (Object.keys(patch).length === 0) {
      skipBlurSaveRef.current = true;
      setError(null);
      setEditing(false);
      return;
    }

    pendingRef.current = true;
    setPending(true);
    setError(null);

    try {
      await updateMeetingAction(meeting.id, patch);
      skipBlurSaveRef.current = true;
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void saveChanges();
  }

  function handleFormBlur(event: FocusEvent<HTMLFormElement>) {
    if (!editing || pendingRef.current || skipBlurSaveRef.current) return;
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && event.currentTarget.contains(nextTarget)) return;

    if (Object.keys(buildPatch()).length === 0) {
      skipBlurSaveRef.current = true;
      setError(null);
      setEditing(false);
      return;
    }
    void saveChanges();
  }

  function handleFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Escape" || pendingRef.current) return;
    event.preventDefault();
    cancelEditing();
  }

  async function handleDelete() {
    if (deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteMeetingAction(meeting.id);
      router.push("/");
      router.refresh();
    } catch (err) {
      setDeleteError(getErrorMessage(err));
      deletingRef.current = false;
      setDeleting(false);
    }
  }

  return (
    <header className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-sm text-sm text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
        >
          <svg
            width={14}
            height={14}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="shrink-0"
          >
            <path d="M19 12H5" />
            <path d="m11 18-6-6 6-6" />
          </svg>
          <span>Back to meetings</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {children}
          {!editing && (
            <button
              type="button"
              onClick={startEditing}
              className="inline-flex items-center rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-muted hover:bg-line/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
            >
              Edit details
            </button>
          )}
          {!editing && !confirmingDelete && (
            <button
              type="button"
              onClick={() => {
                setConfirmingDelete(true);
                setDeleteError(null);
              }}
              className="inline-flex items-center rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
            >
              Delete meeting
            </button>
          )}
        </div>
      </div>

      {editing ? (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          onBlur={handleFormBlur}
          onKeyDown={handleFormKeyDown}
          noValidate
          className="rounded-lg border border-line bg-paper p-4"
        >
          <div className="space-y-3">
            <div>
              <label
                htmlFor="meeting-title"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Title
              </label>
              <input
                id="meeting-title"
                name="title"
                type="text"
                value={draft.title}
                onChange={(event) => {
                  setDraft((current) => ({
                    ...current,
                    title: event.target.value,
                  }));
                  if (error) setError(null);
                }}
                maxLength={500}
                autoFocus
                disabled={pending}
                className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-lg font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
              <div>
                <label
                  htmlFor="meeting-date"
                  className="mb-1 block text-xs font-medium text-muted"
                >
                  Date
                </label>
                <input
                  id="meeting-date"
                  name="date"
                  type="text"
                  inputMode="numeric"
                  placeholder="YYYY-MM-DD"
                  value={draft.date}
                  onChange={(event) => {
                    setDraft((current) => ({
                      ...current,
                      date: event.target.value,
                    }));
                    if (error) setError(null);
                  }}
                  maxLength={10}
                  disabled={pending}
                  className="w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>
              <div>
                <label
                  htmlFor="meeting-participants"
                  className="mb-1 block text-xs font-medium text-muted"
                >
                  Participants{" "}
                  <span className="font-normal">(comma-separated)</span>
                </label>
                <input
                  id="meeting-participants"
                  name="participants"
                  type="text"
                  placeholder="Ada, Grace"
                  value={draft.participants}
                  onChange={(event) => {
                    setDraft((current) => ({
                      ...current,
                      participants: event.target.value,
                    }));
                    if (error) setError(null);
                  }}
                  disabled={pending}
                  className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>
            </div>
          </div>

          {error && (
            <p role="alert" className="mt-3 text-sm text-accent">
              {error}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={pending}
              className="inline-flex items-center rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-paper transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "Saving..." : "Save changes"}
            </button>
            <button
              type="button"
              onClick={cancelEditing}
              disabled={pending}
              className="inline-flex items-center rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:border-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {meeting.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            <time dateTime={meeting.date}>{formatDisplayDate(meeting.date)}</time>
            <span>
              {meeting.participants.length > 0
                ? meeting.participants.join(", ")
                : "No participants listed"}
            </span>
          </div>
        </div>
      )}

      {confirmingDelete && (
        <div
          className="rounded-lg border border-line bg-paper p-4"
          role="group"
          aria-label="Confirm meeting deletion"
        >
          <p className="text-sm text-ink">
            Delete this meeting and all of its minutes and action items? This
            cannot be undone.
          </p>
          {deleteError && (
            <p role="alert" className="mt-2 text-sm text-accent">
              {deleteError}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={deleting}
              className="inline-flex items-center rounded-lg border border-accent bg-accent px-3 py-1.5 text-sm font-medium text-paper transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50"
            >
              {deleting ? "Deleting..." : "Confirm delete"}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmingDelete(false);
                setDeleteError(null);
              }}
              disabled={deleting}
              className="inline-flex items-center rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:border-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
