import type { ActionItem, MeetingDetail, Note } from "@/types";
import { formatElapsed } from "@/lib/timer";

/** `YYYY-MM-DD` -> `Monday, December 14, 2026` */
function formatLongDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return date;
  }
  return parsed.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

/** `Weekly-Product-Sync 2026` -> `weekly-product-sync-2026` */
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");
}

/** Continuation indent that keeps multi-line text inside the `- ` list item. */
const CONTINUATION_INDENT = "  ";

/** Normalize CRLF/CR line endings to LF. */
function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

/** Collapse newlines in inline fields (e.g. owner) so they stay on one line. */
function toSingleLine(text: string): string {
  return normalizeNewlines(text).replace(/\n+/g, " ").trim();
}

/**
 * Preserve line breaks inside a Markdown list item by indenting continuation
 * lines under the bullet instead of letting them break list structure.
 */
function formatListText(text: string): string {
  const lines = normalizeNewlines(text).split("\n");
  while (lines.length > 1 && lines[lines.length - 1].trim().length === 0) {
    lines.pop();
  }
  return lines
    .map((line, index) => {
      if (index === 0) {
        return line;
      }
      return line.trim().length === 0 ? "" : `${CONTINUATION_INDENT}${line}`;
    })
    .join("\n");
}

/** `- \`[05:12]\` Kickoff — scope agreed` */
function renderNoteLine(note: Note): string {
  const stamp =
    typeof note.atSeconds === "number"
      ? ` \`[${formatElapsed(note.atSeconds)}]\``
      : "";
  const text = formatListText(note.text);
  const body =
    note.kind === "note" ? text : `**${note.kind === "decision" ? "Decision" : "Action"}:** ${text}`;
  return `-${stamp} ${body}`;
}

/** `- [ ] Draft the changelog — @Ada` */
function renderActionLine(action: ActionItem): string {
  const box = action.status === "done" ? "[x]" : "[ ]";
  const ownerName = action.owner ? toSingleLine(action.owner) : "";
  const owner = ownerName ? ` — @${ownerName}` : "";
  return `- ${box} ${formatListText(action.text)}${owner}`;
}

/**
 * Render a meeting as the Markdown document described in PLAN.md §5:
 * title, long-form date, participants, minutes stream, action items.
 *
 * Notes without `atSeconds` render without a timestamp; action items without
 * an owner render without the `@owner` suffix.
 */
export function renderMeetingMarkdown(detail: MeetingDetail): string {
  const lines: string[] = [];

  lines.push(`# ${detail.title}`);
  lines.push("");
  lines.push(`**Date:** ${formatLongDate(detail.date)}`);
  const participants = detail.participants.join(", ");
  lines.push(`**Participants:**${participants ? ` ${participants}` : ""}`);

  lines.push("");
  lines.push("## Minutes");
  lines.push("");
  if (detail.notes.length > 0) {
    for (const note of detail.notes) {
      lines.push(renderNoteLine(note));
    }
  } else {
    lines.push("_No minutes recorded._");
  }

  lines.push("");
  lines.push("## Action items");
  lines.push("");
  if (detail.actions.length > 0) {
    for (const action of detail.actions) {
      lines.push(renderActionLine(action));
    }
  } else {
    lines.push("_No action items._");
  }

  return `${lines.join("\n")}\n`;
}
