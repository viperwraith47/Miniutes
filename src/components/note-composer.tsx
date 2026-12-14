"use client";

import { useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";

import { addNoteAction } from "@/app/actions";
import { formatElapsed } from "@/lib/timer";
import type { NoteKind } from "@/types";

const KIND_OPTIONS: { value: NoteKind; label: string }[] = [
  { value: "note", label: "Note" },
  { value: "decision", label: "Decision" },
  { value: "action", label: "Action" },
];

const MAX_TEXT_LENGTH = 20_000;
const MAX_OWNER_LENGTH = 200;

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return "Could not save this entry. Please try again.";
}

export interface NoteComposerProps {
  meetingId: string;
  atSeconds?: number | null;
  resolveAtSeconds?: () => number | null;
}

export function NoteComposer({
  meetingId,
  atSeconds = null,
  resolveAtSeconds,
}: NoteComposerProps) {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<NoteKind>("note");
  const [owner, setOwner] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const trimmedText = text.trim();
    if (!trimmedText) {
      setError("Write something before adding an entry.");
      return;
    }
    if (trimmedText.length > MAX_TEXT_LENGTH) {
      setError(
        `Entries must be ${MAX_TEXT_LENGTH.toLocaleString("en-US")} characters or fewer.`,
      );
      return;
    }

    const trimmedOwner = kind === "action" ? owner.trim() : "";
    if (trimmedOwner.length > MAX_OWNER_LENGTH) {
      setError(`Owner must be ${MAX_OWNER_LENGTH} characters or fewer.`);
      return;
    }

    setPending(true);
    setError(null);

    try {
      const resolvedAtSeconds = resolveAtSeconds ? resolveAtSeconds() : atSeconds;
      await addNoteAction(meetingId, {
        text: trimmedText,
        kind,
        atSeconds: resolvedAtSeconds,
        owner: kind === "action" && trimmedOwner ? trimmedOwner : null,
      });
      setText("");
      setOwner("");
      setKind("note");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!pending) {
      formRef.current?.requestSubmit();
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-3">
      <div>
        <label
          htmlFor="note-text"
          className="mb-1 block text-xs font-medium text-muted"
        >
          New entry
        </label>
        <textarea
          id="note-text"
          name="text"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            if (error) setError(null);
          }}
          onKeyDown={handleTextareaKeyDown}
          rows={3}
          placeholder="Write a note, decision, or action item..."
          disabled={pending}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "note-composer-error" : undefined}
          className="w-full resize-y rounded-lg border border-line bg-paper px-3 py-2 text-sm leading-relaxed text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <fieldset className="flex flex-wrap items-center gap-2" disabled={pending}>
          <legend className="sr-only">Entry kind</legend>
          {KIND_OPTIONS.map((option) => (
            <label key={option.value} className="cursor-pointer">
              <input
                type="radio"
                name="note-kind"
                value={option.value}
                checked={kind === option.value}
                onChange={() => {
                  setKind(option.value);
                  if (error) setError(null);
                }}
                className="peer sr-only"
                disabled={pending}
              />
              <span className="inline-flex items-center rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:border-muted hover:text-ink peer-checked:border-accent peer-checked:bg-accent/10 peer-checked:text-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-paper">
                {option.label}
              </span>
            </label>
          ))}
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          {atSeconds !== null ? (
            <span className="text-xs text-muted">
              Stamps at{" "}
              <span className="font-mono tabular-nums text-ink">
                [{formatElapsed(atSeconds)}]
              </span>
            </span>
          ) : (
            <span className="text-xs text-muted">No timestamp</span>
          )}
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-paper transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "Adding..." : "Add entry"}
          </button>
        </div>
      </div>

      {kind === "action" && (
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
          <label
            htmlFor="note-owner"
            className="shrink-0 text-xs font-medium text-muted"
          >
            Owner <span className="font-normal">(optional)</span>
          </label>
          <input
            id="note-owner"
            name="owner"
            type="text"
            value={owner}
            onChange={(event) => {
              setOwner(event.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Ada"
            maxLength={MAX_OWNER_LENGTH}
            disabled={pending}
            className="w-full rounded-lg border border-line bg-paper px-2.5 py-1 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60 sm:max-w-xs"
          />
        </div>
      )}

      <p className="text-xs text-muted">
        Press{" "}
        <kbd className="rounded border border-line px-1 py-0.5 font-mono text-xs leading-none">
          Enter
        </kbd>{" "}
        to add,{" "}
        <kbd className="rounded border border-line px-1 py-0.5 font-mono text-xs leading-none">
          Shift
        </kbd>
        +
        <kbd className="rounded border border-line px-1 py-0.5 font-mono text-xs leading-none">
          Enter
        </kbd>{" "}
        for a new line.
      </p>

      {error && (
        <p id="note-composer-error" role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
    </form>
  );
}
