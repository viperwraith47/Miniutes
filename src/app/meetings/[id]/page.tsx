import Link from "next/link";

import { ActionList } from "@/components/action-list";
import { ExportButton } from "@/components/export-button";
import { MeetingHeader } from "@/components/meeting-header";
import { MinutesStream } from "@/components/minutes-stream";
import { Timer } from "@/components/timer";
import { getMeeting } from "@/lib/store";
import type { MeetingDetail } from "@/types";

export const dynamic = "force-dynamic";

interface MeetingPageProps {
  params: Promise<{ id: string }>;
}

export default async function MeetingPage({ params }: MeetingPageProps) {
  const { id } = await params;

  let meeting: MeetingDetail | null = null;
  let loadFailed = false;
  try {
    meeting = await getMeeting(id);
  } catch (error) {
    console.error("Failed to load meeting", error);
    loadFailed = true;
  }

  if (loadFailed) {
    return (
      <section className="rounded-lg border border-line bg-paper p-8 text-center">
        <h1 className="text-xl font-semibold tracking-tight text-ink">
          Could not load this meeting
        </h1>
        <p className="mt-2 text-sm text-muted">
          Something went wrong while reading local data. Please try again.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:border-muted hover:bg-line/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
        >
          Back to meetings
        </Link>
      </section>
    );
  }

  if (!meeting) {
    return (
      <section className="rounded-lg border border-line bg-paper p-8 text-center">
        <h1 className="text-xl font-semibold tracking-tight text-ink">
          Meeting not found
        </h1>
        <p className="mt-2 text-sm text-muted">
          This meeting may have been deleted, or the link is incorrect.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:border-muted hover:bg-line/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
        >
          Back to meetings
        </Link>
      </section>
    );
  }

  return (
    <div key={meeting.id} className="space-y-6">
      <MeetingHeader meeting={meeting}>
        <ExportButton meetingId={meeting.id} />
      </MeetingHeader>
      <Timer meetingId={meeting.id} />
      <MinutesStream notes={meeting.notes} />
      <ActionList actions={meeting.actions} />
    </div>
  );
}
