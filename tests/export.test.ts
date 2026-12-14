import { describe, expect, it } from "vitest";
import { renderMeetingMarkdown, slugify } from "@/lib/export";
import type { ActionItem, MeetingDetail, Note } from "@/types";

let counter = 0;
function makeNote(overrides: Partial<Note> = {}): Note {
  counter += 1;
  return {
    id: `note-${counter}`,
    meetingId: "meeting-1",
    text: "Kickoff — scope agreed",
    kind: "note",
    atSeconds: 312,
    createdAt: "2026-12-14T10:00:00.000Z",
    ...overrides,
  };
}

function makeAction(overrides: Partial<ActionItem> = {}): ActionItem {
  counter += 1;
  return {
    id: `action-${counter}`,
    meetingId: "meeting-1",
    text: "Draft the changelog",
    owner: "Ada",
    status: "open",
    noteId: null,
    createdAt: "2026-12-14T10:01:00.000Z",
    ...overrides,
  };
}

function makeMeeting(overrides: Partial<MeetingDetail> = {}): MeetingDetail {
  return {
    id: "meeting-1",
    title: "Weekly Sync",
    date: "2026-12-14",
    participants: ["Ada", "Grace"],
    createdAt: "2026-12-14T09:00:00.000Z",
    updatedAt: "2026-12-14T10:30:00.000Z",
    notes: [],
    actions: [],
    ...overrides,
  };
}

describe("renderMeetingMarkdown", () => {
  it("renders the header, date, and participants", () => {
    const md = renderMeetingMarkdown(makeMeeting());
    expect(md).toContain("# Weekly Sync");
    expect(md).toContain("**Date:** Monday, December 14, 2026");
    expect(md).toContain("**Participants:** Ada, Grace");
  });

  it("renders a plain note with a timestamp", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({ notes: [makeNote({ text: "Kickoff — scope agreed", atSeconds: 312 })] }),
    );
    expect(md).toContain("- `[05:12]` Kickoff — scope agreed");
  });

  it("renders a note without atSeconds with no timestamp", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({ notes: [makeNote({ text: "Untimed remark", atSeconds: null })] }),
    );
    expect(md).toContain("- Untimed remark");
    expect(md).not.toContain("`[");
  });

  it("renders timestamps at an hour with the H:MM:SS form", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({ notes: [makeNote({ text: "Long haul", atSeconds: 3661 })] }),
    );
    expect(md).toContain("- `[1:01:01]` Long haul");
  });

  it("renders decisions with a bold label", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({ notes: [makeNote({ text: "Ship MVP Friday", kind: "decision", atSeconds: 760 })] }),
    );
    expect(md).toContain("- `[12:40]` **Decision:** Ship MVP Friday");
  });

  it("renders action-kind notes with a bold label", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({ notes: [makeNote({ text: "Draft the changelog", kind: "action", atSeconds: 1083 })] }),
    );
    expect(md).toContain("- `[18:03]` **Action:** Draft the changelog");
  });

  it("renders action items with owners", () => {
    const md = renderMeetingMarkdown(makeMeeting({ actions: [makeAction()] }));
    expect(md).toContain("- [ ] Draft the changelog — @Ada");
  });

  it("renders action items without an owner", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({ actions: [makeAction({ owner: null })] }),
    );
    expect(md).toContain("- [ ] Draft the changelog\n");
    expect(md).not.toContain("@");
  });

  it("renders done actions with a checked box", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({ actions: [makeAction({ text: "Book the demo room", owner: "Grace", status: "done" })] }),
    );
    expect(md).toContain("- [x] Book the demo room — @Grace");
  });

  it("renders an empty meeting with both section headers", () => {
    const md = renderMeetingMarkdown(makeMeeting());
    expect(md).toContain("## Minutes");
    expect(md).toContain("## Action items");
    expect(md).not.toContain("- `[");
    expect(md).not.toContain("- [ ]");
  });

  it("ends with a single trailing newline", () => {
    const md = renderMeetingMarkdown(makeMeeting());
    expect(md.endsWith("\n")).toBe(true);
    expect(md.endsWith("\n\n")).toBe(false);
  });

  it("orders notes and actions in array order", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({
        notes: [
          makeNote({ text: "First", atSeconds: 1 }),
          makeNote({ text: "Second", atSeconds: 2 }),
        ],
        actions: [makeAction({ text: "A" }), makeAction({ text: "B" })],
      }),
    );
    expect(md.indexOf("- `[00:01]` First")).toBeLessThan(md.indexOf("- `[00:02]` Second"));
    expect(md.indexOf("- [ ] A")).toBeLessThan(md.indexOf("- [ ] B"));
  });

  it("renders an empty participants list without a dangling colon", () => {
    const md = renderMeetingMarkdown(makeMeeting({ participants: [] }));
    expect(md).toContain("**Participants:**\n");
  });

  it("renders atSeconds 0 as a real 00:00 timestamp", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({ notes: [makeNote({ text: "Start", atSeconds: 0 })] }),
    );
    expect(md).toContain("- `[00:00]` Start");
  });

  it("treats undefined atSeconds like null (no timestamp)", () => {
    const note = {
      ...makeNote({ text: "Malformed timestamp" }),
      atSeconds: undefined,
    } as unknown as Note;
    const md = renderMeetingMarkdown(makeMeeting({ notes: [note] }));
    expect(md).toContain("- Malformed timestamp");
    expect(md).not.toContain("`[");
  });

  it("indents continuation lines for multi-line notes", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({
        notes: [makeNote({ text: "Kickoff agenda:\nScope\nTimeline", atSeconds: 312 })],
      }),
    );
    expect(md).toContain("- `[05:12]` Kickoff agenda:\n  Scope\n  Timeline");
  });

  it("indents continuation lines for multi-line decision and action notes", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({
        notes: [
          makeNote({ text: "Ship MVP\nby Friday", kind: "decision", atSeconds: 760 }),
          makeNote({ text: "Draft changelog\npost release", kind: "action", atSeconds: 1083 }),
        ],
      }),
    );
    expect(md).toContain("- `[12:40]` **Decision:** Ship MVP\n  by Friday");
    expect(md).toContain("- `[18:03]` **Action:** Draft changelog\n  post release");
  });

  it("indents continuation lines for multi-line action items", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({
        actions: [makeAction({ text: "Draft the changelog\nand share in Slack", owner: "Ada" })],
      }),
    );
    expect(md).toContain("- [ ] Draft the changelog\n  and share in Slack — @Ada");
  });

  it("normalizes CRLF newlines in note and action text", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({
        notes: [makeNote({ text: "Line one\r\nLine two", atSeconds: 5 })],
        actions: [makeAction({ text: "Task one\r\nTask two", owner: "Ada" })],
      }),
    );
    expect(md).toContain("- `[00:05]` Line one\n  Line two");
    expect(md).toContain("- [ ] Task one\n  Task two — @Ada");
    expect(md).not.toContain("\r");
  });

  it("keeps blank lines inside multi-line notes without breaking the list", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({
        notes: [makeNote({ text: "First paragraph\n\nSecond paragraph", atSeconds: 10 })],
      }),
    );
    expect(md).toContain("- `[00:10]` First paragraph\n\n  Second paragraph");
  });

  it("trims trailing blank lines from multi-line note text", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({
        notes: [makeNote({ text: "Only line\n\n", atSeconds: 10 })],
      }),
    );
    expect(md).toContain("- `[00:10]` Only line\n\n## Action items");
  });

  it("normalizes multi-line owner names onto the action line", () => {
    const md = renderMeetingMarkdown(
      makeMeeting({
        actions: [makeAction({ text: "Draft the changelog", owner: "Ada\nLovelace" })],
      }),
    );
    expect(md).toContain("- [ ] Draft the changelog — @Ada Lovelace");
  });
});

describe("slugify", () => {
  it("lowercases and hyphenates titles", () => {
    expect(slugify("Weekly Product Sync 2026")).toBe("weekly-product-sync-2026");
  });

  it("strips punctuation and trims separators", () => {
    expect(slugify("  — Standup (Friday)! —  ")).toBe("standup-friday");
  });

  it("returns an empty string when nothing remains", () => {
    expect(slugify("???")).toBe("");
  });
});