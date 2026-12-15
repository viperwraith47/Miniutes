import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { findMeetings } from "@/lib/search";
import type {
  ActionItem,
  ActionStatus,
  Meeting,
  MeetingDetail,
  MeetingSummary,
  NewMeetingInput,
  Note,
  NoteKind,
  SearchResult,
} from "@/types";

interface MeetingRow {
  id: string;
  title: string;
  date: string;
  participants: string;
  created_at: string | null;
  updated_at: string | null;
}

interface MeetingSummaryRow extends MeetingRow {
  note_count: number;
  open_actions: number;
}

interface NoteRow {
  id: string;
  meeting_id: string;
  text: string;
  kind: NoteKind;
  at_seconds: number | null;
  created_at: string;
}

interface ActionRow {
  id: string;
  meeting_id: string;
  text: string;
  owner: string | null;
  status: ActionStatus;
  note_id: string | null;
  created_at: string;
}

const titleSchema = z.string().trim().min(1, "Title is required").max(500);

function isValidCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
  .refine(isValidCalendarDate, "Date must be a valid calendar date");
const participantsSchema = z.array(z.string().trim().min(1).max(200)).max(100);
const ownerSchema = z.string().trim().min(1).max(200).nullable().optional();
const noteOwnerSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z.string().trim().min(1).max(200).nullable().optional(),
);
const meetingInputSchema = z.object({
  title: titleSchema,
  date: dateSchema.optional(),
  participants: participantsSchema.optional(),
});
const meetingPatchSchema = z
  .object({
    title: titleSchema.optional(),
    date: dateSchema.optional(),
    participants: participantsSchema.optional(),
  })
  .strict()
  .refine(
    (patch) => Object.values(patch).some((value) => value !== undefined),
    "No meeting changes supplied",
  );
const noteKindSchema = z.enum(["note", "decision", "action"]);
const noteInputSchema = z.object({
  text: z.string().trim().min(1, "Note text is required").max(20_000),
  kind: noteKindSchema,
  atSeconds: z
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER)
    .nullable()
    .optional(),
  owner: noteOwnerSchema,
});
const notePatchSchema = z
  .object({
    text: z.string().trim().min(1, "Note text is required").max(20_000).optional(),
    kind: noteKindSchema.optional(),
  })
  .strict()
  .refine(
    (patch) => Object.values(patch).some((value) => value !== undefined),
    "No note changes supplied",
  );
const actionInputSchema = z.object({
  text: z.string().trim().min(1, "Action text is required").max(20_000),
  owner: ownerSchema,
  noteId: z.string().uuid().nullable().optional(),
});
const actionStatusSchema = z.enum(["open", "done"]);

function today(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toMeeting(row: MeetingRow): Meeting {
  return {
    id: row.id,
    title: row.title,
    date: row.date,
    participants: JSON.parse(row.participants) as string[],
    createdAt: row.created_at ?? "",
    updatedAt: row.updated_at ?? "",
  };
}

function toMeetingSummary(row: MeetingSummaryRow): MeetingSummary {
  return {
    ...toMeeting(row),
    noteCount: row.note_count,
    openActions: row.open_actions,
  };
}

function toNote(row: NoteRow): Note {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    text: row.text,
    kind: row.kind,
    atSeconds: row.at_seconds,
    createdAt: row.created_at,
  };
}

function toAction(row: ActionRow): ActionItem {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    text: row.text,
    owner: row.owner,
    status: row.status,
    noteId: row.note_id,
    createdAt: row.created_at,
  };
}

function readMeeting(id: string): Meeting | null {
  const row = getDatabase().prepare("SELECT * FROM meetings WHERE id = ?").get(id) as
    | MeetingRow
    | undefined;
  return row ? toMeeting(row) : null;
}

function requireMeeting(id: string): Meeting {
  const meeting = readMeeting(id);
  if (!meeting) {
    throw new Error("Meeting not found");
  }
  return meeting;
}

function readNote(id: string): Note | null {
  const row = getDatabase().prepare("SELECT * FROM notes WHERE id = ?").get(id) as
    | NoteRow
    | undefined;
  return row ? toNote(row) : null;
}

function requireNote(id: string): Note {
  const note = readNote(id);
  if (!note) {
    throw new Error("Note not found");
  }
  return note;
}

function readAction(id: string): ActionItem | null {
  const row = getDatabase().prepare("SELECT * FROM actions WHERE id = ?").get(id) as
    | ActionRow
    | undefined;
  return row ? toAction(row) : null;
}

function requireAction(id: string): ActionItem {
  const action = readAction(id);
  if (!action) {
    throw new Error("Action not found");
  }
  return action;
}

function readMeetingDetail(id: string): MeetingDetail | null {
  const meeting = readMeeting(id);
  if (!meeting) {
    return null;
  }

  const database = getDatabase();
  const notes = database
    .prepare("SELECT * FROM notes WHERE meeting_id = ? ORDER BY created_at ASC, id ASC")
    .all(id) as NoteRow[];
  const actions = database
    .prepare(
      `SELECT * FROM actions WHERE meeting_id = ?
      ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, created_at ASC, id ASC`,
    )
    .all(id) as ActionRow[];

  return { ...meeting, notes: notes.map(toNote), actions: actions.map(toAction) };
}

function requireMeetingDetail(id: string): MeetingDetail {
  const meeting = readMeetingDetail(id);
  if (!meeting) {
    throw new Error("Meeting not found");
  }
  return meeting;
}

export async function createMeeting(input: NewMeetingInput): Promise<Meeting> {
  const { title, date, participants } = meetingInputSchema.parse(input);
  const timestamp = new Date().toISOString();
  const meeting: Meeting = {
    id: crypto.randomUUID(),
    title,
    date: date ?? today(),
    participants: participants ?? [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  getDatabase()
    .prepare(
      `INSERT INTO meetings (id, title, date, participants, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      meeting.id,
      meeting.title,
      meeting.date,
      JSON.stringify(meeting.participants),
      meeting.createdAt,
      meeting.updatedAt,
    );

  return meeting;
}

export async function listMeetings(): Promise<MeetingSummary[]> {
  const rows = getDatabase()
    .prepare(
      `SELECT
        m.*,
        (SELECT COUNT(*) FROM notes n WHERE n.meeting_id = m.id) AS note_count,
        (SELECT COUNT(*) FROM actions a
          WHERE a.meeting_id = m.id AND a.status = 'open') AS open_actions
      FROM meetings m
      ORDER BY m.date DESC, m.created_at DESC, m.id ASC`,
    )
    .all() as MeetingSummaryRow[];
  return rows.map(toMeetingSummary);
}

export async function getMeeting(id: string): Promise<MeetingDetail | null> {
  return readMeetingDetail(id);
}

export async function getNote(id: string): Promise<Note | null> {
  return readNote(id);
}

export async function getAction(id: string): Promise<ActionItem | null> {
  return readAction(id);
}

export async function updateMeeting(
  id: string,
  patch: Partial<Pick<Meeting, "title" | "date" | "participants">>,
): Promise<Meeting> {
  requireMeeting(id);
  const changes = meetingPatchSchema.parse(patch);
  const columns: string[] = [];
  const values: (string | null)[] = [];

  if (changes.title !== undefined) {
    columns.push("title = ?");
    values.push(changes.title);
  }
  if (changes.date !== undefined) {
    columns.push("date = ?");
    values.push(changes.date);
  }
  if (changes.participants !== undefined) {
    columns.push("participants = ?");
    values.push(JSON.stringify(changes.participants));
  }

  columns.push("updated_at = ?");
  values.push(new Date().toISOString());
  getDatabase()
    .prepare(`UPDATE meetings SET ${columns.join(", ")} WHERE id = ?`)
    .run(...values, id);
  return requireMeeting(id);
}

export async function deleteMeeting(id: string): Promise<void> {
  getDatabase().prepare("DELETE FROM meetings WHERE id = ?").run(id);
}

export async function addNote(
  meetingId: string,
  input: { text: string; kind: NoteKind; atSeconds?: number | null; owner?: string | null },
): Promise<Note> {
  const { text, kind, atSeconds, owner } = noteInputSchema.parse(input);
  const database = getDatabase();
  const note: Note = {
    id: crypto.randomUUID(),
    meetingId,
    text,
    kind,
    atSeconds: atSeconds ?? null,
    createdAt: new Date().toISOString(),
  };

  database.transaction(() => {
    requireMeeting(meetingId);
    database
      .prepare(
        `INSERT INTO notes (id, meeting_id, text, kind, at_seconds, created_at)
        VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(note.id, meetingId, text, kind, note.atSeconds, note.createdAt);

    if (kind === "action") {
      database
        .prepare(
          `INSERT INTO actions
            (id, meeting_id, text, owner, status, note_id, created_at)
          VALUES (?, ?, ?, ?, 'open', ?, ?)`,
        )
        .run(
          crypto.randomUUID(),
          meetingId,
          text,
          owner ?? null,
          note.id,
          note.createdAt,
        );
    }
  })();

  return note;
}

export async function updateNote(
  id: string,
  patch: { text?: string; kind?: NoteKind },
): Promise<Note> {
  const existing = requireNote(id);
  const changes = notePatchSchema.parse(patch);
  const database = getDatabase();

  database.transaction(() => {
    const text = changes.text ?? existing.text;
    const kind = changes.kind ?? existing.kind;
    database.prepare("UPDATE notes SET text = ?, kind = ? WHERE id = ?").run(text, kind, id);

    if (text !== existing.text) {
      database.prepare("UPDATE actions SET text = ? WHERE note_id = ?").run(text, id);
    }

    const linked = database
      .prepare("SELECT id FROM actions WHERE note_id = ?")
      .get(id) as { id: string } | undefined;
    if (kind === "action" && !linked) {
      database
        .prepare(
          `INSERT INTO actions
            (id, meeting_id, text, owner, status, note_id, created_at)
          VALUES (?, ?, ?, NULL, 'open', ?, ?)`,
        )
        .run(crypto.randomUUID(), existing.meetingId, text, id, new Date().toISOString());
    } else if (kind !== "action" && linked) {
      database.prepare("DELETE FROM actions WHERE note_id = ?").run(id);
    }
  })();

  return requireNote(id);
}

export async function deleteNote(id: string): Promise<void> {
  const database = getDatabase();
  database.transaction(() => {
    database.prepare("DELETE FROM actions WHERE note_id = ?").run(id);
    database.prepare("DELETE FROM notes WHERE id = ?").run(id);
  })();
}

export async function addAction(
  meetingId: string,
  input: { text: string; owner?: string | null; noteId?: string | null },
): Promise<ActionItem> {
  const { text, owner, noteId } = actionInputSchema.parse(input);
  const database = getDatabase();
  const id = crypto.randomUUID();

  database.transaction(() => {
    requireMeeting(meetingId);
    if (noteId) {
      const note = requireNote(noteId);
      if (note.meetingId !== meetingId) {
        throw new Error("Note must belong to the same meeting");
      }
    }
    database
      .prepare(
        `INSERT INTO actions
          (id, meeting_id, text, owner, status, note_id, created_at)
        VALUES (?, ?, ?, ?, 'open', ?, ?)`,
      )
      .run(id, meetingId, text, owner ?? null, noteId ?? null, new Date().toISOString());
  })();

  return requireAction(id);
}

export async function setActionStatus(
  id: string,
  status: ActionStatus,
): Promise<ActionItem> {
  requireAction(id);
  getDatabase()
    .prepare("UPDATE actions SET status = ? WHERE id = ?")
    .run(actionStatusSchema.parse(status), id);
  return requireAction(id);
}

export async function deleteAction(id: string): Promise<void> {
  getDatabase().prepare("DELETE FROM actions WHERE id = ?").run(id);
}

export async function searchMeetings(query: string): Promise<SearchResult[]> {
  return findMeetings(getDatabase(), query);
}
