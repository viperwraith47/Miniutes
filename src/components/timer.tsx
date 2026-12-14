"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { NoteComposer } from "@/components/note-composer";
import { formatElapsed } from "@/lib/timer";

type TimerStatus = "idle" | "running" | "paused";

const STATUS_LABEL: Record<TimerStatus, string> = {
  idle: "Ready",
  running: "Running",
  paused: "Paused",
};

export function Timer({ meetingId }: { meetingId: string }) {
  const [status, setStatus] = useState<TimerStatus>("idle");
  const [elapsed, setElapsed] = useState(0);
  const startedAtRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef(0);

  useEffect(() => {
    if (status !== "running") return;

    const tick = () => {
      if (startedAtRef.current === null) return;
      const totalMs =
        accumulatedMsRef.current + (Date.now() - startedAtRef.current);
      setElapsed(Math.floor(totalMs / 1000));
    };

    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, [status]);

  const handleStart = useCallback(() => {
    if (status === "running") return;
    startedAtRef.current = Date.now();
    setStatus("running");
  }, [status]);

  const handlePause = useCallback(() => {
    if (status !== "running" || startedAtRef.current === null) return;
    accumulatedMsRef.current += Date.now() - startedAtRef.current;
    startedAtRef.current = null;
    setElapsed(Math.floor(accumulatedMsRef.current / 1000));
    setStatus("paused");
  }, [status]);

  const handleReset = useCallback(() => {
    accumulatedMsRef.current = 0;
    startedAtRef.current = null;
    setElapsed(0);
    setStatus("idle");
  }, []);

  const resolveAtSeconds = useCallback((): number | null => {
    if (status === "idle") return null;
    if (status === "paused") {
      const pausedSeconds = Math.floor(accumulatedMsRef.current / 1000);
      return pausedSeconds > 0 ? pausedSeconds : null;
    }
    const start = startedAtRef.current;
    const totalMs =
      accumulatedMsRef.current + (start !== null ? Date.now() - start : 0);
    return Math.floor(totalMs / 1000);
  }, [status]);

  const atSeconds =
    status === "running" || (status === "paused" && elapsed > 0)
      ? elapsed
      : null;

  return (
    <section
      aria-label="Meeting timer and note composer"
      className="rounded-lg border border-line bg-paper"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="flex items-baseline gap-3">
          <span
            role="timer"
            aria-label="Elapsed meeting time"
            className="font-mono text-3xl tabular-nums tracking-tight text-ink"
          >
            {formatElapsed(elapsed)}
          </span>
          <span className="text-xs font-medium text-muted" aria-live="polite">
            {STATUS_LABEL[status]}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {status === "running" ? (
            <button
              type="button"
              onClick={handlePause}
              className="inline-flex items-center rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:border-muted hover:bg-line/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
            >
              Pause
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex items-center rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-paper transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
            >
              {status === "paused" ? "Resume" : "Start"}
            </button>
          )}
          <button
            type="button"
            onClick={handleReset}
            disabled={status === "idle" && elapsed === 0}
            className="inline-flex items-center rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:border-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line disabled:hover:text-muted"
          >
            Reset
          </button>
        </div>
      </div>

      <div className="px-4 py-4">
        <NoteComposer
          meetingId={meetingId}
          atSeconds={atSeconds}
          resolveAtSeconds={resolveAtSeconds}
        />
      </div>
    </section>
  );
}
