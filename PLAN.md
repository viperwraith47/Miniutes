# Miniutes — Project Plan

**Miniutes** is a local-first meeting-minutes app. You run a meeting with a running
timer, drop timestamped notes / decisions / action items as they happen, and export
clean Markdown afterwards. Single user, no accounts, no cloud — everything lives in
one local SQLite file.

> This document is the single source of truth for the build. If code and this file
> disagree, this file wins unless the coordinator says otherwise on the board.

## 1. MVP scope

In scope (must ship):

1. **Home page** — list of meetings (title, date, participant count, open-action
   count), inline "New meeting" form, search box.
2. **Meeting detail page** — editable title/date/participants; a running meeting
   timer; a minutes stream of timestamped entries; quick-add composer
   (note / decision / action kinds); action-item list with open/done toggle.
3. **Search** — case-insensitive across meeting titles, participants, and note
   text, with matched snippets.
4. **Markdown export** — one-click download of a meeting as formatted `.md`.
5. **Dark / light theme** — system default + manual toggle, persisted in
   `localStorage`.
6. **README.md** — what it is, how to run it, stack, screenshots optional.

Out of scope (do not build): auth, multi-user, realtime collab, cloud sync,
mobile apps, audio recording/transcription, i18n.

## 2. Stack

| Concern    | Choice |
|------------|--------|
| Framework  | Next.js 15 (App Router) + React 19 |
| Language   | TypeScript, `strict: true` |
| Styling    | Tailwind CSS v4 (`@theme` tokens in `globals.css`) |
| Database   | SQLite via `better-sqlite3`, file at `data/miniutes.db` |
| Validation | `zod` |
| Utilities  | `clsx` only |
| Tests      | Vitest (unit tests for `src/lib/**`) |
| Lint       | ESLint (`eslint-config-next`) |

**Exact dependency list** (no additions without coordinator approval on the board):

- runtime: `next@^15`, `react@^19`, `react-dom@^19`, `better-sqlite3@^12`, `zod@^3`, `clsx@^2`
- dev: `typescript@^5`, `@types/node`, `@types/react`, `@types/react-dom`,
  `@types/better-sqlite3`, `tailwindcss@^4`, `@tailwindcss/postcss`, `postcss`,
  `vitest@^3`, `eslint`, `eslint-config-next`

Commands (must all exist and pass):

```
npm run dev      # dev server on :3000
npm run build    # production build, zero TS errors
npm run start
npm run lint     # clean
npm test         # vitest run
```

## 3. Data model & types

`src/types.ts` (created verbatim by scaffold, owned afterwards by nobody):

```ts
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
```

SQLite schema (storage worker implements, one migration in `db.ts`):

- `meetings(id TEXT PK, title TEXT NOT NULL, date TEXT NOT NULL, participants TEXT NOT NULL /* JSON array */, created_at TEXT, updated_at TEXT)`
- `notes(id TEXT PK, meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE, text TEXT NOT NULL, kind TEXT NOT NULL, at_seconds INTEGER, created_at TEXT NOT NULL)`
- `actions(id TEXT PK, meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE, text TEXT NOT NULL, owner TEXT, status TEXT NOT NULL DEFAULT 'open', note_id TEXT, created_at TEXT NOT NULL)`
- Indexes on `notes(meeting_id, created_at)` and `actions(meeting_id)`.
- Enable `PRAGMA foreign_keys = ON` and `journal_mode = WAL`.

## 4. Storage API contract

`src/lib/db.ts` and `src/lib/store.ts` (storage worker owns). UI codes against
these exact signatures; do not change them without posting to the coordinator.

```ts
// src/lib/db.ts
export function getDatabase(): BetterSqlite3.Database; // opens data/miniutes.db, creates dir, applies schema

// src/lib/store.ts  (all async; OK to wrap sync better-sqlite3 calls)
createMeeting(input: NewMeetingInput): Promise<Meeting>
listMeetings(): Promise<MeetingSummary[]>                       // date desc, then createdAt desc
getMeeting(id: string): Promise<MeetingDetail | null>
updateMeeting(id: string, patch: Partial<Pick<Meeting, "title" | "date" | "participants">>): Promise<Meeting>
deleteMeeting(id: string): Promise<void>
addNote(meetingId: string, input: { text: string; kind: NoteKind; atSeconds?: number | null }): Promise<Note>
updateNote(id: string, patch: { text?: string; kind?: NoteKind }): Promise<Note>
deleteNote(id: string): Promise<void>
addAction(meetingId: string, input: { text: string; owner?: string | null; noteId?: string | null }): Promise<ActionItem>
setActionStatus(id: string, status: ActionStatus): Promise<ActionItem>
deleteAction(id: string): Promise<void>
searchMeetings(query: string): Promise<SearchResult[]>          // empty query → []
```

Behavior rule: `addNote` with `kind: "action"` MUST also create a linked
`ActionItem` (`noteId` set, status `open`) in the same transaction. Deleting a
meeting cascades to notes/actions. `src/lib/search.ts` may hold the search
implementation.

`src/app/actions.ts` (storage worker owns): Next Server Actions wrapping each
store function, calling `revalidatePath("/")` and `revalidatePath("/meetings/<id>")`
as appropriate. UI imports these — pages never import `store.ts` directly except
server components reading data.

## 5. Feature contracts

**Timer** (`src/lib/timer.ts`, features worker): pure helpers only —

```ts
formatElapsed(seconds: number): string   // "05:12" under an hour, "1:05:12" above
parseElapsed?(not needed)
```

The `Timer` React component (ui worker, `src/components/timer.tsx`) owns
start/pause/reset state client-side and hands `elapsedSeconds` to the composer so
new notes get stamped.

**Markdown export** (`src/lib/export.ts`, features worker):

```ts
renderMeetingMarkdown(detail: MeetingDetail): string
```

Format:

```md
# {title}

**Date:** Monday, December 14, 2026
**Participants:** Ada, Grace

## Minutes

- `[05:12]` Kickoff — scope agreed
- `[12:40]` **Decision:** Ship MVP Friday
- `[18:03]` **Action:** Draft the changelog

## Action items

- [ ] Draft the changelog — @Ada
- [x] Book the demo room — @Grace
```

Notes without `atSeconds` render without a timestamp. Route handler
`src/app/api/export/[id]/route.ts` (features worker) GETs the meeting via the
store and returns the markdown with
`Content-Disposition: attachment; filename="{slug}.md"`.

## 6. App structure & routes

```
src/
├─ app/
│  ├─ layout.tsx               # root shell: header, nav, ThemeToggle, footer
│  ├─ globals.css              # tailwind import + @theme tokens
│  ├─ page.tsx                 # home: SearchBar, MeetingList, NewMeetingForm
│  ├─ meetings/[id]/page.tsx   # detail: header meta, Timer, NoteComposer, MinutesStream, ActionList, ExportButton
│  ├─ actions.ts               # server actions (storage)
│  └─ api/export/[id]/route.ts # markdown download (features)
├─ components/                 # ui worker owns all
│  ├─ meeting-list.tsx, new-meeting-form.tsx, search-bar.tsx,
│  ├─ minutes-stream.tsx, note-composer.tsx, action-list.tsx,
│  └─ timer.tsx, export-button.tsx, theme-toggle.tsx, empty-state.tsx
├─ lib/
│  ├─ db.ts, store.ts, search.ts   # storage
│  └─ timer.ts, export.ts          # features
└─ types.ts
tests/                             # *.test.ts colocated with vitest.config.ts at root
data/                              # sqlite file; gitignored (keep data/.gitkeep)
```

UI behavior notes:

- Home list rows link to `/meetings/[id]`; empty state has a friendly prompt.
- Composer: textarea + kind selector (note/decision/action) + optional owner field
  shown when kind=action; Enter submits, Shift+Enter newline.
- Minutes stream shows `[MM:SS]` monospace stamps, decision/action badges,
  inline delete.
- Action list grouped: open first, done below (strikethrough).
- Detail header fields edit in place (server action on blur/save).
- Keyboard-friendly, no alert()/confirm() — use inline confirmation.

## 7. Design tokens

Tailwind v4 `@theme` in `globals.css` (scaffold defines; ui consumes):

- Palette: warm paper neutrals — `--color-paper: #faf9f6`, `--color-ink: #1d1b18`,
  `--color-muted: #6f6a61`, `--color-line: #e5e1d8`, accent `--color-accent: #b45309`
  (amber-700), plus dark-mode variants under `.dark`
  (`--color-paper: #161513`, `--color-ink: #ece9e2`, `--color-line: #2c2a26`,
  accent `#f59e0b`).
- Fonts: system sans default; `--font-mono` stack for timestamps.
- Aesthetic: quiet, editorial, paper-like. Cards with 1px `--color-line` borders,
  rounded-lg, no gradients, no glassmorphism, no emoji labels.

## 8. Conventions

- TypeScript strict; no `any` unless unavoidable; no `@ts-ignore`.
- Server Components by default; `"use client"` only where state/effects require.
- IDs: `crypto.randomUUID()`. Dates: ISO strings. Timestamps rendered via
  `formatElapsed`.
- Tailwind utilities only; no new CSS files besides `globals.css`.
- Errors surface as inline UI messages, never crash the page.
- Git: commit per work item with conventional prefixes (`scaffold:`, `storage:`,
  `ui:`, `features:`, `docs:`). Always `git add <specific paths>` — never `git add -A`
  (other workers share this working copy). Never edit files owned by another worker.

## 9. Module ownership (swarm contract)

| Worker   | Owns (exclusive) |
|----------|------------------|
| scaffold | `package.json`, lockfile, `tsconfig.json`, `next.config.ts`, postcss config, `.gitignore`, `vitest.config.ts`, `src/app/layout.tsx`, `src/app/globals.css`, `src/types.ts`, placeholder `src/app/page.tsx` |
| storage  | `src/lib/db.ts`, `src/lib/store.ts`, `src/lib/search.ts`, `src/app/actions.ts`, `tests/store.test.ts`, `tests/search.test.ts`, `data/.gitkeep` |
| ui       | `src/app/page.tsx`, `src/app/meetings/[id]/page.tsx`, all of `src/components/**` |
| features | `src/lib/timer.ts`, `src/lib/export.ts`, `src/app/api/export/[id]/route.ts`, `tests/timer.test.ts`, `tests/export.test.ts` |
| verifier | owns no files; runs commands and reports |

`next.config.ts` must set `serverExternalPackages: ["better-sqlite3"]`.
`tsconfig.json` paths: `"@/*": ["./src/*"]`. `vitest.config.ts` aliases `@/` → `src/`.
Node >= 20 required.

## 10. Definition of done

1. `npm install && npm run build` — zero errors.
2. `npm test` — all green (store CRUD + cascade, search, `formatElapsed`,
   `renderMeetingMarkdown` snapshot-ish assertions).
3. `npm run lint` — clean.
4. Live smoke (verifier, against `npm run dev`): create a meeting → start timer →
   add a note, a decision, and an action with owner → toggle the action done →
   export `.md` and check contents → search finds it → delete works. All via the UI.
5. README.md complete.
6. Clean git history per §8.

</value#9a9392ca>