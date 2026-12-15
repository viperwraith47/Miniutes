# Miniutes

**Miniutes** is a local-first meeting-minutes app. Run a meeting with a running
timer, drop timestamped notes, decisions, and action items as they happen, and
export clean Markdown afterwards. Single user, no accounts, no cloud — everything
lives in one local SQLite file.

## Features

- **Meetings home** — browse all meetings with title, date, participant count, and
  open-action count. Create a new meeting inline and search from the search box,
  which shows matching results and snippets above the meeting list.
- **Meeting workspace** — edit the meeting's title, date, and participants in
  place; start, pause, and reset a timestamp-based meeting timer; and capture
  timestamped notes as the conversation unfolds.
- **Minutes stream** — a chronological feed of notes, decisions, and actions.
  Decisions and actions carry distinct badges, timestamps render in monospace
  (`[MM:SS]` or `[H:MM:SS]`), and entries can be removed with an inline
  confirmation.
- **Actions with owners** — adding a note of kind `action` also opens a linked
  action item (with an optional owner). Action items are grouped with open items
  first and completed items below with strikethrough, and can be toggled between
  open and done.
- **Search** — case-insensitive search across meeting titles, participants, and
  note text, returning matched snippets.
- **Markdown export** — one-click download of a meeting as a formatted `.md` file
  with its minutes and an action-item checklist.
- **Dark / light theme** — follows the system preference by default, with a header
  toggle persisted in `localStorage`.

## Tech stack

| Concern    | Choice |
|------------|--------|
| Framework  | Next.js 15 (App Router) + React 19 |
| Language   | TypeScript, `strict: true` |
| Styling    | Tailwind CSS v4 (`@theme` tokens in `src/app/globals.css`) |
| Database   | SQLite via `better-sqlite3` (`data/miniutes.db`) |
| Validation | `zod` |
| Utilities  | `clsx` |
| Tests      | Vitest |
| Lint       | ESLint (`eslint-config-next`) |

Node.js 20 or newer is required.

## Getting started

Install dependencies and start the development server:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

Available scripts:

| Command | Description |
|---------|-------------|
| `npm run dev` | Start the development server on port 3000 |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm test` | Run the Vitest unit test suite once |

## Data storage

Everything is stored locally in a single SQLite database at `data/miniutes.db`.
The file is created automatically on first use along with the `data/` directory,
and is gitignored — only `data/.gitkeep` is tracked. The database is opened with
`PRAGMA foreign_keys = ON` and `journal_mode = WAL`; deleting a meeting cascades
to its notes and action items.

To start fresh, stop the server and delete `data/miniutes.db` (and any WAL
sidecar files `miniutes.db-wal` / `miniutes.db-shm`); the schema is recreated on
the next request.

## Usage guide

1. **Create a meeting** — on the home page, open the "New meeting" form, enter a
   title (and optionally a date and participants), and submit. The meeting appears
   in the list and links to `/meetings/<id>`.
2. **Run the timer** — on the meeting page, press **Start** when the meeting
   begins. **Pause** freezes the elapsed time and **Reset** returns it to zero.
   New entries are stamped with the elapsed time while the timer has been started.
3. **Compose notes, decisions, and actions** — use the quick-add composer: type
   your text, pick a kind (`note`, `decision`, or `action`), and for actions add an
   optional owner. Press **Enter** to save (or **Shift+Enter** for a newline). An
   action entry automatically creates a linked open action item.
4. **Track action items** — toggle an action between open and done from the
   action list; done items move below open ones and are struck through. Remove an
   entry or action using its inline delete confirmation.
5. **Search** — type in the home page search box to find meetings by title,
   participant, or note text. Matching snippets are shown with each result.
6. **Export Markdown** — use the export button on a meeting page to download the
   meeting as a `.md` file containing its metadata, timestamped minutes stream, and
   action-item checklist.
7. **Toggle the theme** — the theme button in the header cycles through System,
   Light, and Dark. Your choice is saved under the `miniutes-theme` key in
   `localStorage`, and an inline head script applies the theme before paint to
   avoid a flash on load.

## Project structure

```text
src/
├─ app/
│  ├─ layout.tsx               # root shell: header, nav, ThemeToggle, footer, theme bootstrap script
│  ├─ globals.css              # Tailwind import + @theme design tokens (light and dark)
│  ├─ page.tsx                 # home: search, meeting list, new-meeting form
│  ├─ meetings/[id]/page.tsx   # meeting detail: header, timer, composer, minutes stream, actions, export
│  ├─ actions.ts               # server actions wrapping the storage layer
│  └─ api/export/[id]/route.ts # Markdown download route
├─ components/                 # UI components (client components where state is needed)
├─ lib/
│  ├─ db.ts                    # SQLite connection and schema migration
│  ├─ store.ts                 # meeting, note, and action persistence
│  ├─ search.ts                # case-insensitive search with snippets
│  ├─ timer.ts                 # elapsed-time formatting
│  └─ export.ts                # Markdown rendering
└─ types.ts                    # shared domain types
tests/                         # Vitest unit tests
data/                          # local SQLite database (gitignored; data/.gitkeep tracked)
```

## Scope

Miniutes is intentionally small: single-user, offline-first, and local-only.
Accounts, multi-user collaboration, realtime sync, cloud storage, audio
recording/transcription, and internationalization are out of scope.
