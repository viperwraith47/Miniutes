"use client";

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";

import { searchMeetingsAction } from "@/app/actions";
import { EmptyState } from "@/components/empty-state";
import { formatCount, formatMeetingDate } from "@/components/meeting-list";
import type { SearchResult } from "@/types";

type SearchStatus = "idle" | "loading" | "success" | "error";

const DEBOUNCE_MS = 200;
const MAX_VISIBLE_MATCHES = 3;

function friendlyError(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message.trim();
    if (message && message.length <= 160 && !message.includes("NEXT_")) {
      return message;
    }
  }
  return "Search failed. Please try again.";
}

export function SearchBar() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const trimmedQuery = query.trim();

  useEffect(() => {
    if (!trimmedQuery) {
      requestIdRef.current += 1;
      setResults(null);
      setStatus("idle");
      setError(null);
      return;
    }

    const requestId = ++requestIdRef.current;
    setStatus("loading");
    setError(null);

    let cancelled = false;
    const timeout = window.setTimeout(() => {
      void (async () => {
        try {
          const nextResults = await searchMeetingsAction(trimmedQuery);
          if (cancelled || requestIdRef.current !== requestId) {
            return;
          }
          setResults(nextResults);
          setStatus("success");
        } catch (caught) {
          if (cancelled || requestIdRef.current !== requestId) {
            return;
          }
          setResults(null);
          setError(friendlyError(caught));
          setStatus("error");
        }
      })();
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [trimmedQuery]);

  function clearSearch(): void {
    setQuery("");
    inputRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "Escape" && query.length > 0) {
      event.preventDefault();
      clearSearch();
    }
  }

  const isSearching = status === "loading";
  const hasQuery = trimmedQuery.length > 0;
  const showStaleResults =
    isSearching && results !== null && results.length > 0;

  let statusMessage = "";
  if (isSearching) {
    statusMessage = "Searching meetings…";
  } else if (status === "success" && results !== null) {
    statusMessage =
      results.length === 0
        ? "No matching meetings."
        : `${formatCount(results.length, "result")} found.`;
  }

  return (
    <div className="space-y-3">
      <div
        role="search"
        className="flex items-center gap-2 rounded-lg border border-line bg-paper py-1 pl-3 pr-1 transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25"
      >
        <label htmlFor="meeting-search" className="sr-only">
          Search meetings
        </label>
        <input
          ref={inputRef}
          id="meeting-search"
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder="Search meetings, participants, and notes"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          aria-controls="meeting-search-results"
          className="w-full bg-transparent py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-none"
        />
        {query.length > 0 ? (
          <button
            type="button"
            onClick={clearSearch}
            aria-label="Clear search"
            className="shrink-0 rounded-md px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Clear
          </button>
        ) : null}
      </div>

      <div id="meeting-search-results" className="space-y-3">
        <p className="sr-only" role="status">
          {statusMessage}
        </p>

        {hasQuery ? (
          <section
            aria-label="Search results"
            aria-busy={isSearching}
            className="space-y-3"
          >
            {isSearching ? (
              <p className="font-mono text-xs text-muted">Searching…</p>
            ) : null}

            {status === "error" && error ? (
              <p
                role="alert"
                className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-accent"
              >
                {error}
              </p>
            ) : null}

            {status === "success" && results !== null ? (
              results.length === 0 ? (
                <EmptyState
                  title="No matching meetings"
                  description={`Nothing matched “${trimmedQuery}”. Try a different title, participant, or phrase from your notes.`}
                />
              ) : (
                <>
                  <p className="text-xs text-muted">
                    {formatCount(results.length, "result")} for{" "}
                    <span className="text-ink">“{trimmedQuery}”</span>
                  </p>
                  <SearchResultsList results={results} />
                </>
              )
            ) : null}

            {showStaleResults && results !== null ? (
              <div className="opacity-50">
                <SearchResultsList results={results} />
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}

function SearchResultsList({ results }: { results: SearchResult[] }) {
  return (
    <ul className="space-y-3">
      {results.map((result) => (
        <SearchResultCard key={result.meeting.id} result={result} />
      ))}
    </ul>
  );
}

function SearchResultCard({ result }: { result: SearchResult }) {
  const { meeting, matches } = result;
  const visibleMatches = matches.slice(0, MAX_VISIBLE_MATCHES);
  const hiddenMatchCount = matches.length - visibleMatches.length;

  return (
    <li className="group relative rounded-lg border border-line bg-paper p-4 transition-colors hover:border-accent/50 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-base font-medium text-ink">
          <Link
            href={`/meetings/${meeting.id}`}
            className="after:absolute after:inset-0 focus-visible:outline-none group-hover:text-accent"
          >
            {meeting.title}
          </Link>
        </h3>
        <time
          dateTime={meeting.date}
          className="font-mono text-xs text-muted"
        >
          {formatMeetingDate(meeting.date)}
        </time>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <span>{formatCount(meeting.participants.length, "participant")}</span>
        <span aria-hidden="true">·</span>
        <span
          className={clsx(
            meeting.openActions > 0 && "font-medium text-accent",
          )}
        >
          {meeting.openActions > 0
            ? formatCount(meeting.openActions, "open action")
            : "No open actions"}
        </span>
        <span aria-hidden="true">·</span>
        <span>{formatCount(meeting.noteCount, "note")}</span>
      </div>

      {visibleMatches.length > 0 ? (
        <ul className="mt-3 space-y-1.5 border-t border-line pt-3">
          {visibleMatches.map((match, index) => (
            <li
              key={`${match.noteId ?? "details"}-${index}`}
              className="break-words border-l-2 border-line pl-3 text-sm text-muted"
            >
              {match.snippet}
            </li>
          ))}
          {hiddenMatchCount > 0 ? (
            <li className="pl-3 text-xs text-muted">
              +{hiddenMatchCount} more{" "}
              {hiddenMatchCount === 1 ? "match" : "matches"}
            </li>
          ) : null}
        </ul>
      ) : null}
    </li>
  );
}
