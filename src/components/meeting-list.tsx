import clsx from "clsx";
import Link from "next/link";

import type { MeetingSummary } from "@/types";

interface MeetingListProps {
  meetings: MeetingSummary[];
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatMeetingDate(isoDate: string): string {
  const match = DATE_PATTERN.exec(isoDate);
  if (!match) {
    return isoDate;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }

  try {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date);
  } catch {
    return isoDate;
  }
}

export function formatCount(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function MeetingList({ meetings }: MeetingListProps) {
  return (
    <ul className="space-y-3">
      {meetings.map((meeting) => (
        <li
          key={meeting.id}
          className="group relative rounded-lg border border-line bg-paper p-4 transition-colors hover:border-accent/50 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25"
        >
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
        </li>
      ))}
    </ul>
  );
}
