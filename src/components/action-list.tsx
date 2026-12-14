"use client";

import { useState } from "react";
import clsx from "clsx";

import { deleteActionAction, setActionStatusAction } from "@/app/actions";
import type { ActionItem } from "@/types";

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

function summarizeText(text: string): string {
  const singleLine = text.replace(/\s+/g, " ").trim();
  return singleLine.length > 60 ? `${singleLine.slice(0, 60)}...` : singleLine;
}

interface ActionListProps {
  actions: ActionItem[];
}

export function ActionList({ actions }: ActionListProps) {
  const [pendingToggleId, setPendingToggleId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; message: string } | null>(
    null,
  );

  const openActions = actions.filter((action) => action.status === "open");
  const doneActions = actions.filter((action) => action.status === "done");
  const isBusy = pendingToggleId !== null || pendingDeleteId !== null;

  async function handleToggle(action: ActionItem) {
    if (isBusy) return;
    setPendingToggleId(action.id);
    setError(null);
    try {
      await setActionStatusAction(
        action.id,
        action.status === "open" ? "done" : "open",
      );
    } catch (err) {
      setError({ id: action.id, message: getErrorMessage(err) });
    } finally {
      setPendingToggleId(null);
    }
  }

  async function handleDelete(actionId: string) {
    if (isBusy) return;
    setPendingDeleteId(actionId);
    setError(null);
    try {
      await deleteActionAction(actionId);
      setConfirmingId(null);
    } catch (err) {
      setError({ id: actionId, message: getErrorMessage(err) });
    } finally {
      setPendingDeleteId(null);
    }
  }

  function renderItem(action: ActionItem) {
    const isDone = action.status === "done";
    const isConfirming = confirmingId === action.id;
    const isDeleting = pendingDeleteId === action.id;
    const actionError = error?.id === action.id ? error.message : null;
    const checkboxId = `action-checkbox-${action.id}`;
    const snippet = summarizeText(action.text);

    return (
      <li
        key={action.id}
        aria-busy={pendingToggleId === action.id || isDeleting || undefined}
        className={clsx(
          "px-4 py-3",
          pendingToggleId === action.id && "opacity-60",
        )}
      >
        <div className="flex items-start gap-3">
          <input
            id={checkboxId}
            type="checkbox"
            checked={isDone}
            onChange={() => void handleToggle(action)}
            disabled={isBusy}
            aria-label={
              isDone
                ? `Mark "${snippet}" as open`
                : `Mark "${snippet}" as done`
            }
            className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-line accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50"
          />
          <label
            htmlFor={checkboxId}
            className="min-w-0 flex-1 cursor-pointer text-sm leading-relaxed"
          >
            <span
              className={clsx(
                "whitespace-pre-wrap break-words",
                isDone ? "text-muted line-through" : "text-ink",
              )}
            >
              {action.text}
            </span>
            {action.owner && (
              <span className="ml-2 break-words font-mono text-xs text-muted">
                @{action.owner}
              </span>
            )}
          </label>

          {!isConfirming && (
            <button
              type="button"
              onClick={() => {
                setConfirmingId(action.id);
                setError(null);
              }}
              disabled={isBusy}
              aria-label={`Delete action: ${snippet}`}
              className="shrink-0 rounded-lg border border-transparent px-2 py-1 text-xs font-medium text-muted transition-colors hover:border-line hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50"
            >
              Delete
            </button>
          )}
        </div>

        {isConfirming && (
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2">
            <span className="text-xs text-muted">
              Delete this action item?
            </span>
            <button
              type="button"
              onClick={() => void handleDelete(action.id)}
              disabled={isBusy}
              className="inline-flex items-center rounded-lg border border-accent px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isDeleting ? "Deleting..." : "Confirm"}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmingId(null);
                setError(null);
              }}
              disabled={isBusy}
              className="inline-flex items-center rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:border-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        )}

        {actionError && (
          <p role="alert" className="mt-2 text-xs text-accent">
            {actionError}
          </p>
        )}
      </li>
    );
  }

  return (
    <section
      aria-label="Action items"
      className="rounded-lg border border-line bg-paper"
    >
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold tracking-tight text-ink">
          Action items
        </h2>
        <span className="font-mono text-xs tabular-nums text-muted">
          {openActions.length} open
          {doneActions.length > 0 ? ` / ${doneActions.length} done` : ""}
        </span>
      </header>

      {actions.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted">
          No action items yet. Add one with the Action kind in the composer
          above.
        </p>
      ) : (
        <div>
          {openActions.length > 0 ? (
            <ul className="divide-y divide-line">
              {openActions.map((action) => renderItem(action))}
            </ul>
          ) : (
            <p className="px-4 py-4 text-sm text-muted">
              All action items are done.
            </p>
          )}

          {doneActions.length > 0 && (
            <div className="border-t border-line">
              <h3 className="px-4 pt-3 text-xs font-medium text-muted">Done</h3>
              <ul className="mt-1 divide-y divide-line">
                {doneActions.map((action) => renderItem(action))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
