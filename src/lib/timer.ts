/**
 * Pure timer helpers for Miniutes.
 *
 * Renders a running elapsed time as `MM:SS` below an hour and `H:MM:SS`
 * from an hour up. No React, no state, no I/O — the `Timer` component
 * (ui worker, `src/components/timer.tsx`) owns the ticking state and calls
 * these helpers for display and for stamping new notes.
 */

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;

/** Zero-pad a number to at least two digits ("5" -> "05"). */
function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

/**
 * Format a number of elapsed seconds.
 *
 * - `0`     -> `"00:00"`
 * - `59`    -> `"00:59"`
 * - `60`    -> `"01:00"`
 * - `3599`  -> `"59:59"`
 * - `3600`  -> `"1:00:00"`
 * - `3661`  -> `"1:01:01"`
 *
 * Fractional seconds are truncated; negative and non-finite values clamp to
 * zero so a never-started timer never renders `NaN`.
 */
export function formatElapsed(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;

  const hours = Math.floor(safe / SECONDS_PER_HOUR);
  const minutes = Math.floor((safe % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const secs = safe % SECONDS_PER_MINUTE;

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(secs)}`;
  }
  return `${pad(minutes)}:${pad(secs)}`;
}