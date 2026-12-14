export type NoteKind = "note" | "decision" | "action";
export type ActionStatus = "open" | "done";

export interface Meeting {
  id: string;            // crypto.randomUUID()
  title: string;
  date: string;          // ISO date "YYYY-MM-DD"
  participants: string[];
  createdAt: string;     // ISO datetime
  updatedAt: string;
}

export interface Note {
  id: string;
  meetingId: string;
  text: string;
  kind: NoteKind;
  atSeconds: number | null;  // elapsed meeting seconds, null if timer not running
  createdAt: string;
}

export interface ActionItem {
  id: string;
  meetingId: string;
  text: string;
  owner: string | null;
  status: ActionStatus;
  noteId: string | null;     // note that spawned it, if any
  createdAt: string;
}

export interface MeetingDetail extends Meeting {
  notes: Note[];             // ordered by createdAt asc
  actions: ActionItem[];
}

export interface MeetingSummary extends Meeting {
  noteCount: number;
  openActions: number;
}

export interface SearchResult {
  meeting: MeetingSummary;
  matches: { noteId: string | null; snippet: string }[];  // noteId null = title/participant hit
}

export interface NewMeetingInput {
  title: string;
  date?: string;             // defaults to today
  participants?: string[];
}