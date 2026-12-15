import BetterSqlite3 from "better-sqlite3";
import { beforeEach, describe, expect, it, vi } from "vitest";

const database = new BetterSqlite3(":memory:");
vi.mock("@/lib/db", () => ({ getDatabase: () => database }));

import {
  addAction,
  addNote,
  createMeeting,
  searchMeetings,
  setActionStatus,
} from "@/lib/store";

beforeEach(() => {
  database.exec(
    "DROP TABLE IF EXISTS actions; DROP TABLE IF EXISTS notes; DROP TABLE IF EXISTS meetings;",
  );
  database.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE meetings (id TEXT PRIMARY KEY, title TEXT NOT NULL, date TEXT NOT NULL, participants TEXT NOT NULL, created_at TEXT, updated_at TEXT);
    CREATE TABLE notes (id TEXT PRIMARY KEY, meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE, text TEXT NOT NULL, kind TEXT NOT NULL, at_seconds INTEGER, created_at TEXT NOT NULL);
    CREATE TABLE actions (id TEXT PRIMARY KEY, meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE, text TEXT NOT NULL, owner TEXT, status TEXT NOT NULL DEFAULT 'open', note_id TEXT, created_at TEXT NOT NULL);
    CREATE INDEX notes_meeting_created_idx ON notes(meeting_id, created_at);
    CREATE INDEX actions_meeting_idx ON actions(meeting_id);
  `);
});

describe("searchMeetings", () => {
  it("returns no results for empty queries", async () => {
    await createMeeting({ title: "Roadmap" });
    expect(await searchMeetings("")).toEqual([]);
    expect(await searchMeetings("   ")).toEqual([]);
  });

  it("matches titles, participants, and note text case-insensitively", async () => {
    const titleMeeting = await createMeeting({
      title: "Quarterly Planning",
      participants: ["Ada"],
    });
    const participantMeeting = await createMeeting({
      title: "Sync",
      participants: ["Grace Hopper"],
    });
    const noteMeeting = await createMeeting({ title: "Standup" });
    const note = await addNote(noteMeeting.id, {
      text: "Discuss the RELEASE checklist",
      kind: "note",
    });

    expect((await searchMeetings("planning"))[0].meeting.id).toBe(titleMeeting.id);
    expect((await searchMeetings("grace"))[0].meeting.id).toBe(participantMeeting.id);

    const results = await searchMeetings("release");
    expect(results).toHaveLength(1);
    expect(results[0].meeting.id).toBe(noteMeeting.id);
    expect(results[0].matches[0]).toMatchObject({ noteId: note.id });
    expect(results[0].matches[0].snippet).toContain("RELEASE");
  });

  it("includes accurate meeting summary counts", async () => {
    const meeting = await createMeeting({ title: "Searchable Planning" });
    await addNote(meeting.id, { text: "Planning note", kind: "note" });
    const doneAction = await addAction(meeting.id, { text: "Planning action" });
    await addAction(meeting.id, { text: "Open planning action" });
    await setActionStatus(doneAction.id, "done");

    const results = await searchMeetings("planning");
    expect(results).toHaveLength(1);
    expect(results[0].meeting).toMatchObject({
      id: meeting.id,
      noteCount: 1,
      openActions: 1,
    });
  });

  it("matches non-ASCII text case-insensitively in titles, participants, and notes", async () => {
    const titleMeeting = await createMeeting({ title: "CAFÉ planning" });
    const participantMeeting = await createMeeting({
      title: "Sync",
      participants: ["ÜBER Owner"],
    });
    const noteMeeting = await createMeeting({ title: "Agenda" });
    const note = await addNote(noteMeeting.id, { text: "CAFÉ agenda", kind: "note" });

    const cafeResults = await searchMeetings("café");
    expect(cafeResults.map((result) => result.meeting.id).sort()).toEqual(
      [titleMeeting.id, noteMeeting.id].sort(),
    );
    expect(cafeResults.find((result) => result.meeting.id === titleMeeting.id)?.matches).toEqual([
      { noteId: null, snippet: "CAFÉ planning" },
    ]);
    expect(cafeResults.find((result) => result.meeting.id === noteMeeting.id)?.matches).toEqual([
      { noteId: note.id, snippet: "CAFÉ agenda" },
    ]);

    const participantResults = await searchMeetings("über");
    expect(participantResults).toHaveLength(1);
    expect(participantResults[0].meeting.id).toBe(participantMeeting.id);
    expect(participantResults[0].matches).toEqual([{ noteId: null, snippet: "ÜBER Owner" }]);
  });

  it("returns no results for oversized queries without throwing", async () => {
    await createMeeting({ title: "Roadmap" });
    await expect(searchMeetings("z".repeat(50_000))).resolves.toEqual([]);
    await expect(searchMeetings("%".repeat(50_000))).resolves.toEqual([]);
    await expect(searchMeetings("a".repeat(20_000))).resolves.toEqual([]);
  });

  it("tolerates corrupt participants JSON without throwing", async () => {
    const meeting = await createMeeting({ title: "Good title", participants: ["Ada"] });
    await addNote(meeting.id, { text: "Good note", kind: "note" });
    database
      .prepare("UPDATE meetings SET participants = ? WHERE id = ?")
      .run("{not-json", meeting.id);

    const results = await searchMeetings("good");
    expect(results).toHaveLength(1);
    expect(results[0].meeting.id).toBe(meeting.id);
    expect(results[0].meeting.participants).toEqual([]);
    await expect(searchMeetings("ada")).resolves.toEqual([]);
    await expect(searchMeetings("zzz")).resolves.toEqual([]);
  });
});

describe("search snippets", () => {
  it("returns matched participant snippets instead of an unrelated title", async () => {
    const meeting = await createMeeting({
      title: "Weekly Sync",
      participants: ["Ada Lovelace", "Grace Hopper"],
    });

    const results = await searchMeetings("grace");
    expect(results).toHaveLength(1);
    expect(results[0].meeting.id).toBe(meeting.id);
    expect(results[0].matches).toEqual([{ noteId: null, snippet: "Grace Hopper" }]);
  });

  it("returns title then participant metadata matches before note matches", async () => {
    const meeting = await createMeeting({
      title: "Grace Planning",
      participants: ["Grace Hopper", "Ada Lovelace"],
    });
    const note = await addNote(meeting.id, {
      text: "Grace to confirm the agenda",
      kind: "note",
    });

    const results = await searchMeetings("grace");
    expect(results).toHaveLength(1);
    expect(results[0].matches).toEqual([
      { noteId: null, snippet: "Grace Planning" },
      { noteId: null, snippet: "Grace Hopper" },
      { noteId: note.id, snippet: "Grace to confirm the agenda" },
    ]);
  });

  it("does not leak a long unrelated title when only a participant matches", async () => {
    const longTitle = `Internal sync ${"x".repeat(400)}`;
    await createMeeting({
      title: longTitle,
      participants: ["Grace Hopper"],
    });

    const results = await searchMeetings("grace");
    expect(results).toHaveLength(1);
    expect(results[0].matches).toEqual([{ noteId: null, snippet: "Grace Hopper" }]);
    expect(results[0].matches[0].snippet).not.toContain("Internal sync");
  });

  it("truncates long matched note snippets around the hit", async () => {
    const meeting = await createMeeting({ title: "Long notes" });
    const longText = `${"prefix ".repeat(40)}needle ${"suffix ".repeat(40)}`;
    const note = await addNote(meeting.id, { text: longText, kind: "note" });

    const results = await searchMeetings("needle");
    expect(results).toHaveLength(1);
    const match = results[0].matches[0];
    expect(match.noteId).toBe(note.id);
    expect(match.snippet).toContain("needle");
    expect(match.snippet.startsWith("…")).toBe(true);
    expect(match.snippet.endsWith("…")).toBe(true);
    expect(match.snippet.length).toBeLessThan(200);
    expect(match.snippet.length).toBeLessThan(longText.length);
  });

  it("truncates long matched participant snippets", async () => {
    const participant = `${"A".repeat(180)} Zebra`;
    await createMeeting({ title: "Sync", participants: [participant] });

    const results = await searchMeetings("zebra");
    expect(results).toHaveLength(1);
    const matchSnippet = results[0].matches[0].snippet;
    expect(matchSnippet).toContain("Zebra");
    expect(matchSnippet.startsWith("…")).toBe(true);
    expect(matchSnippet.length).toBeLessThan(120);
  });
});

describe("LIKE escaping", () => {
  it("matches %, _, and backslash literally across titles, participants, and notes", async () => {
    const percentTitle = await createMeeting({ title: "Budget 100% done" });
    const percentOther = await createMeeting({ title: "Budget 100 percent" });
    const percentParticipant = await createMeeting({
      title: "Club",
      participants: ["100% Club"],
    });

    const underscoreTitle = await createMeeting({ title: "Plan A_B" });
    const underscoreOther = await createMeeting({ title: "Plan AxB" });
    const underscoreParticipant = await createMeeting({
      title: "Members",
      participants: ["A_B Team"],
    });

    const backslashTitle = await createMeeting({ title: "Path C\\D" });
    const backslashOther = await createMeeting({ title: "Path CXD" });
    const backslashParticipant = await createMeeting({
      title: "Paths",
      participants: ["C\\D Owner"],
    });

    const noteMeeting = await createMeeting({ title: "Notes" });
    await addNote(noteMeeting.id, {
      text: "Coverage at 100% for A_B and C\\D",
      kind: "note",
    });

    const percentIds = (await searchMeetings("100%")).map((result) => result.meeting.id);
    expect(percentIds.sort()).toEqual(
      [percentTitle.id, percentParticipant.id, noteMeeting.id].sort(),
    );
    expect(percentIds).not.toContain(percentOther.id);

    const underscoreIds = (await searchMeetings("A_B")).map((result) => result.meeting.id);
    expect(underscoreIds.sort()).toEqual(
      [underscoreTitle.id, underscoreParticipant.id, noteMeeting.id].sort(),
    );
    expect(underscoreIds).not.toContain(underscoreOther.id);

    const backslashIds = (await searchMeetings("C\\D")).map((result) => result.meeting.id);
    expect(backslashIds.sort()).toEqual(
      [backslashTitle.id, backslashParticipant.id, noteMeeting.id].sort(),
    );
    expect(backslashIds).not.toContain(backslashOther.id);
  });
});

describe("result ordering", () => {
  it("orders meetings and matches deterministically", async () => {
    const meetingLater = await createMeeting({
      title: "Alpha Later",
      date: "2026-03-01",
      participants: ["Ada"],
    });
    const meetingMain = await createMeeting({
      title: "Alpha Main",
      date: "2026-03-01",
      participants: ["Alpha Owner", "Beta"],
    });
    const meetingOlder = await createMeeting({
      title: "Alpha Older",
      date: "2026-02-01",
      participants: ["Ada"],
    });

    const setMeetingCreated = database.prepare(
      "UPDATE meetings SET created_at = ?, updated_at = ? WHERE id = ?",
    );
    setMeetingCreated.run("2026-03-01T12:00:00.000Z", "2026-03-01T12:00:00.000Z", meetingLater.id);
    setMeetingCreated.run("2026-03-01T10:00:00.000Z", "2026-03-01T10:00:00.000Z", meetingMain.id);
    setMeetingCreated.run("2026-02-01T10:00:00.000Z", "2026-02-01T10:00:00.000Z", meetingOlder.id);

    const noteFirst = await addNote(meetingMain.id, {
      text: "Alpha first by time",
      kind: "note",
    });
    const noteTieA = await addNote(meetingMain.id, { text: "Alpha tie A", kind: "note" });
    const noteTieB = await addNote(meetingMain.id, { text: "Alpha tie B", kind: "note" });
    const noteLast = await addNote(meetingMain.id, {
      text: "Alpha last by time",
      kind: "note",
    });

    const setNoteCreated = database.prepare("UPDATE notes SET created_at = ? WHERE id = ?");
    setNoteCreated.run("2026-03-01T08:00:00.000Z", noteFirst.id);
    setNoteCreated.run("2026-03-01T09:00:00.000Z", noteTieA.id);
    setNoteCreated.run("2026-03-01T09:00:00.000Z", noteTieB.id);
    setNoteCreated.run("2026-03-01T10:00:00.000Z", noteLast.id);

    const results = await searchMeetings("alpha");
    expect(results.map((result) => result.meeting.id)).toEqual([
      meetingLater.id,
      meetingMain.id,
      meetingOlder.id,
    ]);

    const expectedTies = [noteTieA, noteTieB]
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map((note) => ({
        noteId: note.id,
        snippet: note.id === noteTieA.id ? "Alpha tie A" : "Alpha tie B",
      }));

    expect(results[1].matches).toEqual([
      { noteId: null, snippet: "Alpha Main" },
      { noteId: null, snippet: "Alpha Owner" },
      { noteId: noteFirst.id, snippet: "Alpha first by time" },
      ...expectedTies,
      { noteId: noteLast.id, snippet: "Alpha last by time" },
    ]);
  });
});
