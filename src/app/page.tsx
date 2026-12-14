import { EmptyState } from "@/components/empty-state";
import { MeetingList } from "@/components/meeting-list";
import { NewMeetingForm } from "@/components/new-meeting-form";
import { SearchBar } from "@/components/search-bar";
import { listMeetings } from "@/lib/store";
import type { MeetingSummary } from "@/types";

export const dynamic = "force-dynamic";

function getLocalToday(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export default async function HomePage() {
  let meetings: MeetingSummary[] = [];
  let loadError: string | null = null;

  try {
    meetings = await listMeetings();
  } catch {
    loadError = "Could not load your meetings right now. Refresh the page to try again.";
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Meetings
        </h1>
        <p className="mt-1 text-sm text-muted">
          Notes, decisions, and action items from every meeting — stored
          locally on this machine.
        </p>
      </header>

      <SearchBar />

      <NewMeetingForm defaultDate={getLocalToday()} />

      <section className="space-y-3">
        {loadError ? (
          <p
            role="alert"
            className="rounded-lg border border-line bg-paper px-4 py-3 text-sm text-accent"
          >
            {loadError}
          </p>
        ) : meetings.length === 0 ? (
          <EmptyState
            title="No meetings yet"
            description="Create your first meeting above to start capturing minutes, decisions, and action items."
          />
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-sm font-medium text-ink">All meetings</h2>
              <span className="font-mono text-xs text-muted">
                {meetings.length}
              </span>
            </div>
            <MeetingList meetings={meetings} />
          </>
        )}
      </section>
    </div>
  );
}
