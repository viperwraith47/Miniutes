import BetterSqlite3 from "better-sqlite3";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ActionStatus, NoteKind } from "@/types";

const database = new BetterSqlite3(":memory:");
vi.mock("@/lib/db", () => ({ getDatabase: () => database }));

import {
  addAction,
  addNote,
  createMeeting,
  deleteAction,
  deleteMeeting,
  deleteNote,
  getAction,
  getMeeting,
  getNote,
  listMeetings,
  setActionStatus,
  updateMeeting,
  updateNote,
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

describe("meeting CRUD", () => {
  it("creates, lists, gets, updates, and deletes meetings", async () => {
    const created = await createMeeting({
      title: "Planning",
      date: "2026-12-14",
      participants: ["Ada"],
    });
    expect(created.id).toBeTruthy();
    expect(created.createdAt).toBe(created.updatedAt);
    expect((await listMeetings())[0].title).toBe("Planning");
    expect((await getMeeting(created.id))?.participants).toEqual(["Ada"]);
    const updated = await updateMeeting(created.id, {
      title: "Updated",
      participants: ["Grace"],
    });
    expect(updated.title).toBe("Updated");
    expect(updated.updatedAt >= created.updatedAt).toBe(true);
    await deleteMeeting(created.id);
    expect(await getMeeting(created.id)).toBeNull();
  });

  it("cascades meeting deletion to notes and actions", async () => {
    const meeting = await createMeeting({ title: "Cascade" });
    const note = await addNote(meeting.id, { text: "Do this", kind: "action" });
    await addAction(meeting.id, { text: "Extra", owner: "Ada" });
    await deleteMeeting(meeting.id);
    expect(database.prepare("SELECT COUNT(*) AS count FROM notes").get()).toEqual({ count: 0 });
    expect(database.prepare("SELECT COUNT(*) AS count FROM actions").get()).toEqual({ count: 0 });
    expect(note.kind).toBe("action");
  });
});

describe("listMeetings", () => {
  it("orders by date desc, createdAt desc, then id asc", async () => {
    const newerDate = await createMeeting({ title: "Newer date", date: "2026-06-01" });
    const late = await createMeeting({ title: "Late", date: "2026-05-01" });
    const early = await createMeeting({ title: "Early", date: "2026-05-01" });
    const tieA = await createMeeting({ title: "Tie A", date: "2026-05-01" });
    const tieB = await createMeeting({ title: "Tie B", date: "2026-05-01" });

    const setTimestamp = database.prepare(
      "UPDATE meetings SET created_at = ?, updated_at = ? WHERE id = ?",
    );
    setTimestamp.run("2026-06-01T01:00:00.000Z", "2026-06-01T01:00:00.000Z", newerDate.id);
    setTimestamp.run("2026-05-01T09:00:00.000Z", "2026-05-01T09:00:00.000Z", late.id);
    setTimestamp.run("2026-05-01T08:00:00.000Z", "2026-05-01T08:00:00.000Z", early.id);
    setTimestamp.run("2026-05-01T08:00:00.000Z", "2026-05-01T08:00:00.000Z", tieA.id);
    setTimestamp.run("2026-05-01T08:00:00.000Z", "2026-05-01T08:00:00.000Z", tieB.id);

    const tied = [early, tieA, tieB].sort((a, b) =>
      a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    );
    const listed = await listMeetings();

    expect(listed.map((meeting) => meeting.id)).toEqual([
      newerDate.id,
      late.id,
      ...tied.map((meeting) => meeting.id),
    ]);
  });

  it("includes note counts and open action counts", async () => {
    const meeting = await createMeeting({ title: "Counts" });
    await addNote(meeting.id, { text: "One", kind: "note" });
    await addNote(meeting.id, { text: "Action one", kind: "action" });
    const secondActionNote = await addNote(meeting.id, { text: "Action two", kind: "action" });
    const detail = await getMeeting(meeting.id);
    expect(detail).not.toBeNull();
    const doneCandidate = detail!.actions.find((action) => action.noteId !== secondActionNote.id);
    expect(doneCandidate).toBeDefined();
    await setActionStatus(doneCandidate!.id, "done");

    const summary = (await listMeetings()).find((item) => item.id === meeting.id);
    expect(summary).toMatchObject({ noteCount: 3, openActions: 1 });
  });
});

describe("validation", () => {
  it("rejects impossible calendar dates", async () => {
    const invalidDates = [
      "2026-02-31",
      "2025-02-29",
      "2026-04-31",
      "2026-13-01",
      "2026-00-10",
      "2026-01-00",
      "2026-01-32",
      "2026-1-1",
      "not-a-date",
    ];

    for (const date of invalidDates) {
      await expect(createMeeting({ title: "Bad date", date })).rejects.toThrow(/Date must/);
    }

    const valid = await createMeeting({ title: "Leap day", date: "2024-02-29" });
    expect(valid.date).toBe("2024-02-29");

    await expect(updateMeeting(valid.id, { date: "2026-02-31" })).rejects.toThrow(
      "Date must be a valid calendar date",
    );
    expect((await getMeeting(valid.id))?.date).toBe("2024-02-29");
  });

  it("rejects invalid meeting, note, action, and status payloads", async () => {
    await expect(createMeeting({ title: "   " })).rejects.toThrow("Title is required");
    await expect(createMeeting({ title: "x".repeat(501) })).rejects.toThrow();
    await expect(
      createMeeting({
        title: "Too many",
        participants: Array.from({ length: 101 }, (_, index) => `P${index}`),
      }),
    ).rejects.toThrow();

    const meeting = await createMeeting({ title: "Validation" });
    const emptyMeetingPatch = {};
    await expect(updateMeeting(meeting.id, emptyMeetingPatch)).rejects.toThrow(
      "No meeting changes supplied",
    );
    const undefinedMeetingPatch = { title: undefined };
    await expect(updateMeeting(meeting.id, undefinedMeetingPatch)).rejects.toThrow(
      "No meeting changes supplied",
    );
    const unknownMeetingPatch = { title: "Renamed", extra: true };
    await expect(updateMeeting(meeting.id, unknownMeetingPatch)).rejects.toThrow();
    await expect(updateMeeting("missing", { title: "Renamed" })).rejects.toThrow(
      "Meeting not found",
    );
    const mixedMeetingPatch = { title: "Renamed", date: undefined };
    expect((await updateMeeting(meeting.id, mixedMeetingPatch)).title).toBe("Renamed");

    await expect(addNote(meeting.id, { text: "  ", kind: "note" })).rejects.toThrow(
      "Note text is required",
    );
    await expect(
      addNote(meeting.id, { text: "Bad kind", kind: "reminder" as unknown as NoteKind }),
    ).rejects.toThrow();
    await expect(
      addNote(meeting.id, { text: "Negative", kind: "note", atSeconds: -1 }),
    ).rejects.toThrow();
    await expect(
      addNote(meeting.id, { text: "Fractional", kind: "note", atSeconds: 1.5 }),
    ).rejects.toThrow();
    await expect(
      addNote(meeting.id, { text: "Huge", kind: "note", atSeconds: 1e21 }),
    ).rejects.toThrow();
    await expect(
      addNote(meeting.id, { text: "Owner too long", kind: "action", owner: "a".repeat(201) }),
    ).rejects.toThrow();

    const note = await addNote(meeting.id, { text: "Valid", kind: "note" });
    const emptyNotePatch = {};
    await expect(updateNote(note.id, emptyNotePatch)).rejects.toThrow(
      "No note changes supplied",
    );
    const undefinedNotePatch = { text: undefined };
    await expect(updateNote(note.id, undefinedNotePatch)).rejects.toThrow(
      "No note changes supplied",
    );
    const unknownNotePatch = { text: "Changed", extra: true };
    await expect(updateNote(note.id, unknownNotePatch)).rejects.toThrow();
    await expect(updateNote("missing", { text: "Changed" })).rejects.toThrow("Note not found");
    const mixedNotePatch = { text: "Changed", kind: undefined };
    expect((await updateNote(note.id, mixedNotePatch)).text).toBe("Changed");

    await expect(addAction(meeting.id, { text: "   " })).rejects.toThrow(
      "Action text is required",
    );
    await expect(
      addAction(meeting.id, { text: "Bad note", noteId: "not-a-uuid" }),
    ).rejects.toThrow();
    await expect(
      addAction(meeting.id, { text: "Owner too long", owner: "a".repeat(201) }),
    ).rejects.toThrow();

    const action = await addAction(meeting.id, { text: "Check" });
    await expect(
      setActionStatus(action.id, "pending" as unknown as ActionStatus),
    ).rejects.toThrow();
  });
});

describe("notes and actions", () => {
  it("creates and updates notes and creates linked actions transactionally", async () => {
    const meeting = await createMeeting({ title: "Notes" });
    const note = await addNote(meeting.id, { text: "Kickoff", kind: "note", atSeconds: 12 });
    const updated = await updateNote(note.id, { text: "Kickoff updated", kind: "decision" });
    expect(updated.kind).toBe("decision");
    const actionNote = await addNote(meeting.id, { text: "Ship", kind: "action" });
    const detail = await getMeeting(meeting.id);
    expect(detail?.actions).toHaveLength(1);
    expect(detail?.actions[0].noteId).toBe(actionNote.id);
    await deleteNote(actionNote.id);
    expect((await getMeeting(meeting.id))?.actions).toHaveLength(0);
  });

  it("supports action CRUD and status toggling", async () => {
    const meeting = await createMeeting({ title: "Actions" });
    const action = await addAction(meeting.id, { text: "Book room", owner: "Grace" });
    expect(action.status).toBe("open");
    expect((await setActionStatus(action.id, "done")).status).toBe("done");
    expect((await setActionStatus(action.id, "open")).status).toBe("open");
    await deleteAction(action.id);
    expect((await getMeeting(meeting.id))?.actions).toHaveLength(0);
  });

  it("sets the linked action owner for action notes", async () => {
    const meeting = await createMeeting({ title: "Owners" });
    const ownedNote = await addNote(meeting.id, {
      text: "  Draft changelog  ",
      kind: "action",
      atSeconds: 42,
      owner: "  Ada  ",
    });
    expect(ownedNote.text).toBe("Draft changelog");
    expect(ownedNote.atSeconds).toBe(42);

    const nullOwnerNote = await addNote(meeting.id, {
      text: "Book room",
      kind: "action",
      owner: null,
    });
    const blankOwnerNote = await addNote(meeting.id, {
      text: "Send recap",
      kind: "action",
      owner: "   ",
    });
    const plainNote = await addNote(meeting.id, {
      text: "Just a note",
      kind: "note",
      owner: "Grace",
    });

    const detail = await getMeeting(meeting.id);
    expect(detail).not.toBeNull();
    expect(detail!.notes.map((note) => note.id)).toContain(plainNote.id);
    expect(detail!.actions).toHaveLength(3);

    const byNoteId = new Map(detail!.actions.map((action) => [action.noteId, action]));
    expect(byNoteId.get(ownedNote.id)).toMatchObject({
      text: "Draft changelog",
      owner: "Ada",
      status: "open",
      createdAt: ownedNote.createdAt,
    });
    expect(byNoteId.get(nullOwnerNote.id)?.owner).toBeNull();
    expect(byNoteId.get(blankOwnerNote.id)?.owner).toBeNull();
  });

  it("syncs linked actions across note text and kind transitions", async () => {
    const meeting = await createMeeting({ title: "Transitions" });
    const note = await addNote(meeting.id, { text: "Initial", kind: "note" });

    await updateNote(note.id, { text: "Promoted", kind: "action" });
    let detail = await getMeeting(meeting.id);
    expect(detail).not.toBeNull();
    expect(detail!.actions).toHaveLength(1);
    const linkedActionId = detail!.actions[0].id;
    expect(detail!.actions[0]).toMatchObject({
      id: linkedActionId,
      text: "Promoted",
      owner: null,
      status: "open",
      noteId: note.id,
    });

    await setActionStatus(linkedActionId, "done");
    await updateNote(note.id, { text: "Promoted and edited" });
    detail = await getMeeting(meeting.id);
    expect(detail!.notes[0].text).toBe("Promoted and edited");
    expect(detail!.actions).toHaveLength(1);
    expect(detail!.actions[0]).toMatchObject({
      id: linkedActionId,
      text: "Promoted and edited",
      status: "done",
    });

    await updateNote(note.id, { kind: "decision" });
    detail = await getMeeting(meeting.id);
    expect(detail!.notes[0]).toMatchObject({ kind: "decision", text: "Promoted and edited" });
    expect(detail!.actions).toHaveLength(0);

    await updateNote(note.id, { kind: "action" });
    detail = await getMeeting(meeting.id);
    expect(detail!.actions).toHaveLength(1);
    expect(detail!.actions[0]).toMatchObject({
      text: "Promoted and edited",
      owner: null,
      status: "open",
      noteId: note.id,
    });
    expect(detail!.actions[0].id).not.toBe(linkedActionId);

    await updateNote(note.id, { text: "Final", kind: "note" });
    detail = await getMeeting(meeting.id);
    expect(detail!.notes[0]).toMatchObject({ text: "Final", kind: "note" });
    expect(detail!.actions).toHaveLength(0);
  });

  it("rejects linked actions referencing a note from another meeting", async () => {
    const meetingA = await createMeeting({ title: "A" });
    const meetingB = await createMeeting({ title: "B" });
    const noteA = await addNote(meetingA.id, { text: "Shared note", kind: "note" });

    await expect(
      addAction(meetingB.id, { text: "Cross meeting", noteId: noteA.id }),
    ).rejects.toThrow("Note must belong to the same meeting");
    expect((await getMeeting(meetingB.id))?.actions).toHaveLength(0);

    await expect(
      addAction(meetingA.id, {
        text: "Missing note",
        noteId: "11111111-1111-4111-8111-111111111111",
      }),
    ).rejects.toThrow("Note not found");

    const linked = await addAction(meetingA.id, {
      text: "Same meeting",
      owner: "  Ada  ",
      noteId: noteA.id,
    });
    expect(linked).toMatchObject({
      meetingId: meetingA.id,
      text: "Same meeting",
      owner: "Ada",
      status: "open",
      noteId: noteA.id,
    });
  });

  it("reads individual notes and actions and returns null when missing", async () => {
    const meeting = await createMeeting({ title: "Lookups" });
    const note = await addNote(meeting.id, { text: "Lookup note", kind: "decision" });
    const action = await addAction(meeting.id, { text: "Lookup action", owner: "Grace" });

    expect(await getNote(note.id)).toEqual(note);
    expect(await getAction(action.id)).toEqual(action);
    expect(await getNote("missing")).toBeNull();
    expect(await getAction("missing")).toBeNull();

    await deleteNote(note.id);
    expect(await getNote(note.id)).toBeNull();
    await deleteAction(action.id);
    expect(await getAction(action.id)).toBeNull();
  });

  it("does not write notes or linked actions when the meeting is missing", async () => {
    await expect(
      addNote("missing", { text: "Missing", kind: "action", owner: "Ada" }),
    ).rejects.toThrow("Meeting not found");
    await expect(addAction("missing", { text: "Missing" })).rejects.toThrow(
      "Meeting not found",
    );
    expect(database.prepare("SELECT COUNT(*) AS count FROM notes").get()).toEqual({ count: 0 });
    expect(database.prepare("SELECT COUNT(*) AS count FROM actions").get()).toEqual({
      count: 0,
    });
  });
});
