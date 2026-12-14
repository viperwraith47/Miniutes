import type BetterSqlite3 from "better-sqlite3";

import type { MeetingSummary, SearchResult } from "@/types";

interface MeetingRow {
  id: string;
  title: string;
  date: string;
  participants: string;
  created_at: string | null;
  updated_at: string | null;
  note_count: number;
  open_actions: number;
}

interface NoteMatchRow {
  meeting_id: string;
  note_id: string;
  text: string;
}

const MAX_SNIPPET_LENGTH = 120;

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function snippet(text: string, query: string): string {
  if (text.length <= MAX_SNIPPET_LENGTH) {
    return text;
  }

  const matchIndex = text.toLowerCase().indexOf(query.toLowerCase());
  if (matchIndex < 0) {
    return `${text.slice(0, MAX_SNIPPET_LENGTH)}…`;
  }

  const querySpan = Math.min(query.length, MAX_SNIPPET_LENGTH);
  const start = Math.max(0, matchIndex - 40);
  const end = Math.min(text.length, matchIndex + querySpan + 60);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

function parseParticipants(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((value): value is string => typeof value === "string");
  } catch {
    return [];
  }
}

export function findMeetings(
  database: BetterSqlite3.Database,
  query: string,
): SearchResult[] {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) {
    return [];
  }

  const likeQuery = `%${escapeLike(normalizedQuery)}%`;
  const meetings = database
    .prepare(
      `SELECT
        m.id, m.title, m.date, m.participants, m.created_at, m.updated_at,
        (SELECT COUNT(*) FROM notes n WHERE n.meeting_id = m.id) AS note_count,
        (SELECT COUNT(*) FROM actions a
          WHERE a.meeting_id = m.id AND a.status = 'open') AS open_actions
      FROM meetings m
      WHERE m.title LIKE ? ESCAPE '\\' COLLATE NOCASE
        OR EXISTS (
          SELECT 1 FROM json_each(m.participants) p
          WHERE p.value LIKE ? ESCAPE '\\' COLLATE NOCASE
        )
        OR EXISTS (
          SELECT 1 FROM notes n
          WHERE n.meeting_id = m.id AND n.text LIKE ? ESCAPE '\\' COLLATE NOCASE
        )
      ORDER BY m.date DESC, m.created_at DESC, m.id ASC`,
    )
    .all(likeQuery, likeQuery, likeQuery) as MeetingRow[];

  if (meetings.length === 0) {
    return [];
  }

  const meetingIds = meetings.map((row) => row.id);
  const placeholders = meetingIds.map(() => "?").join(", ");
  const noteMatches = database
    .prepare(
      `SELECT meeting_id, id AS note_id, text
      FROM notes
      WHERE meeting_id IN (${placeholders})
        AND text LIKE ? ESCAPE '\\' COLLATE NOCASE
      ORDER BY created_at ASC, id ASC`,
    )
    .all(...meetingIds, likeQuery) as NoteMatchRow[];
  const matchesByMeeting = new Map<string, NoteMatchRow[]>();

  for (const match of noteMatches) {
    const matches = matchesByMeeting.get(match.meeting_id) ?? [];
    matches.push(match);
    matchesByMeeting.set(match.meeting_id, matches);
  }

  const queryLower = normalizedQuery.toLowerCase();
  const results: SearchResult[] = [];

  for (const row of meetings) {
    const participants = parseParticipants(row.participants);
    const matches: SearchResult["matches"] = [];

    if (row.title.toLowerCase().includes(queryLower)) {
      matches.push({ noteId: null, snippet: snippet(row.title, normalizedQuery) });
    }

    for (const participant of participants) {
      if (participant.toLowerCase().includes(queryLower)) {
        matches.push({ noteId: null, snippet: snippet(participant, normalizedQuery) });
      }
    }

    for (const match of matchesByMeeting.get(row.id) ?? []) {
      matches.push({ noteId: match.note_id, snippet: snippet(match.text, normalizedQuery) });
    }

    if (matches.length === 0) {
      continue;
    }

    const meeting: MeetingSummary = {
      id: row.id,
      title: row.title,
      date: row.date,
      participants,
      createdAt: row.created_at ?? "",
      updatedAt: row.updated_at ?? "",
      noteCount: row.note_count,
      openActions: row.open_actions,
    };

    results.push({ meeting, matches });
  }

  return results;
}
