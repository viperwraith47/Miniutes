"use client";

import { useState } from "react";

import { deleteNoteAction } from "@/app/actions";
import { formatElapsed } from "@/lib/timer";
import type { Note } from "@/types";

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return "Could not delete this entry. Please try again.";
}

function summarizeText(text: string): string {
  const singleLine = text.replace(/\s+/g, " ").trim();
  return singleLine.length > 60 ? `${singleLine.slice(0, 60)}...` : singleLine;
}

interface MinutesStreamProps {
  notes: Note[];
}

export function MinutesStream({ notes }: MinutesStreamProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; message: string } | null>(
    null,
  );

  async function handleDelete(noteId: string) {
    if (pendingId !== null) return;
    setPendingId(noteId);
    setError(null);
    try {
      await deleteNoteAction(noteId);
      setConfirmingId(null);
    } catch (err) {
      setError({ id: noteId, message: getErrorMessage(err) });
    } finally {
      setPendingId(null);
    }
  }

  return (
    <section
      aria-label="Minutes stream"
      className="rounded-lg border border-line bg-paper"
    >
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold tracking-tight text-ink">
          Minutes
        </h2>
        <span className="font-mono text-xs tabular-nums text-muted">
          {notes.length} {notes.length === 1 ? "entry" : "entries"}
        </span>
      </header>

      {notes.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted">
          No minutes yet. Add a note, decision, or action above to start the
          record.
        </p>
      ) : (
        <ol className="divide-y divide-line">
          {notes.map((note) => {
            const isConfirming = confirmingId === note.id;
            const isPending = pendingId === note.id;
            const noteError = error?.id === note.id ? error.message : null;

            return (
              <li key={note.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {(note.atSeconds !== null || note.kind !== "note") && (
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        {note.atSeconds !== null && (
                          <span className="font-mono text-xs tabular-nums text-muted">
                            [{formatElapsed(note.atSeconds)}]
                          </span>
                        )}
                        {note.kind === "decision" && (
                          <span className="inline-flex items-center rounded border border-accent/40 bg-accent/10 px-1.5 py-0.5 text-xs font-medium leading-none text-accent">
                            Decision
                          </span>
                        )}
                        {note.kind === "action" && (
                          <span className="inline-flex items-center rounded border border-ink/20 bg-ink/5 px-1.5 py-0.5 text-xs font-medium leading-none text-ink">
                            Action
                          </span>
                        )}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">
                      {note.text}
                    </p>
                  </div>

                  {!isConfirming && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmingId(note.id);
                        setError(null);
                      }}
                      disabled={pendingId !== null}
                      aria-label={`Delete entry: ${summarizeText(note.text)}`}
                      className="shrink-0 rounded-lg border border-transparent px-2 py-1 text-xs font-medium text-muted transition-colors hover:border-line hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Delete
                    </button>
                  )}
                </div>

                {isConfirming && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2">
                    <span className="text-xs text-muted">
                      Delete this entry?
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDelete(note.id)}
                      disabled={pendingId !== null}
                      className="inline-flex items-center rounded-lg border border-accent px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isPending ? "Deleting..." : "Confirm"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmingId(null);
                        setError(null);
                      }}
                      disabled={pendingId !== null}
                      className="inline-flex items-center rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:border-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {noteError && (
                  <p role="alert" className="mt-2 text-xs text-accent">
                    {noteError}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
