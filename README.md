# 🗒️ Miniutes — local-first meeting minutes

<p align="center">
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js%2015-black?style=flat-square&logo=nextdotjs&logoColor=white" />
  <img alt="React 19" src="https://img.shields.io/badge/React%2019-61DAFB?style=flat-square&logo=react&logoColor=black" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Tailwind CSS v4" src="https://img.shields.io/badge/Tailwind%20CSS%20v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" />
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white" />
  <img alt="Vitest" src="https://img.shields.io/badge/Vitest-729B1B?style=flat-square&logo=vitest&logoColor=white" />
  <img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow?style=flat-square" />
</p>

**Miniutes** is a local-first meeting-minutes app: run your meeting with a timer, capture timestamped notes, decisions, and action items as they happen, and export clean Markdown when you're done. Single user, no accounts, no cloud — everything lives in one local SQLite file.

---

## ✨ Features

- **⏱️ Meeting timer** — start, pause, and reset a running timer that stamps every entry with elapsed time (`[MM:SS]`, or `[H:MM:SS]` past an hour).
- **📝 Timestamped minutes stream** — a chronological feed of notes, decisions, and actions, each with a distinct badge and an inline delete confirmation.
- **✅ Actions with owners** — an `action` note spawns a linked action item with an optional owner; open items sit on top, done items are struck through below, and you can toggle either way.
- **🔍 Search with snippets** — case-insensitive matching across meeting titles, participants, and note text, returning matched snippets above the meeting list.
- **📤 Markdown export** — one click downloads the meeting as a formatted `.md` file: metadata, timestamped minutes, and an action-item checklist.
- **🌗 System-aware theme** — follows your OS preference by default, with a light / dark / system toggle persisted in `localStorage`.

## 🛠️ How It Works

```
┌──────────────┐   ┌──────────────┐   ┌──────────────────────┐   ┌──────────────────┐
│ 1. New meeting │──▶│ 2. Run timer  │──▶│ 3. Capture minutes   │──▶│ 4. Track actions  │
│ (home page)     │   │ (start/pause) │   │ notes · decisions ·  │   │ open → done       │
└──────────────┘   └──────────────┘   │ actions, timestamped │   └──────────────────┘
                                                        │                      │
                                                        ▼                      ▼
                                            ┌──────────────────────────────────────┐
                                            │ Everything lives in one local SQLite  │
                                            │ file — data/miniutes.db (no cloud)     │
                                            └──────────────────────────────────────┘
                                            │
                                            ▼
                                            ┌──────────────────────┐
                                            │ 5. Export Markdown    │
                                            │ .md with minutes +    │
                                            │ action-item checklist  │
                                            └──────────────────────┘
```

### Under the hood

- **Next.js 15 (App Router) + React 19** with server components and server actions (`src/app/actions.ts`) wrapping a thin storage layer; TypeScript in `strict` mode throughout.
- **SQLite via `better-sqlite3`** at `data/miniutes.db`, created and migrated on first run, with WAL journaling and foreign-key cascades (deleting a meeting removes its notes and actions).
- **Search** runs a single parameterized query across titles, participants, and notes, then builds match snippets around hits.
- **The timer** is a client component built on pure helpers (`formatElapsed`) that clamp invalid values and never render `NaN`.
- **The theme** is applied by an inline head script before paint, so there's no flash of the wrong theme.
- **Validation and tests** — inputs are parsed with `zod`; the store, search, export, and timer logic are covered by a Vitest suite.

## 🚀 Build and Run

Requires **Node.js 20 or newer**.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

| Command | Description |
|---------|-------------|
| `npm run dev` | Start the development server on port 3000 |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm test` | Run the Vitest unit test suite once |
| `./build.sh` | Build and package the macOS desktop app as `dist/Miniutes.dmg` |

### Desktop app (macOS)

`./build.sh` wraps the production build in an [Electron](https://www.electronjs.org/) desktop app and packages it with `electron-builder`:

```text
Miniutes.dmg
└── Miniutes.app        # double-click to launch; no Node.js required
    └── Contents/Resources/serve   # bundled standalone Next.js server
```

- The SQLite database is created on first launch under `~/Library/Application Support/Miniutes/data/` — nothing is written into the app bundle.
- The bundle is unsigned, so macOS Gatekeeper may ask you to right-click the app and choose **Open** the first time.
- Requires macOS and Node.js 20+ to build (Node 26 verified).

### Using Miniutes

1. **Create a meeting** — from the home page, open the "New meeting" form, enter a title (optionally a date and participants), and submit.
2. **Run the timer** — press **Start** when the meeting begins; **Pause** freezes elapsed time and **Reset** returns it to zero.
3. **Capture minutes** — type in the quick-add composer, pick a kind (`note`, `decision`, or `action`), add an optional owner for actions, and press **Enter** (or **Shift+Enter** for a newline). Actions automatically create a linked open action item.
4. **Track action items** — toggle actions open/done from the action list; remove any entry or action with its inline delete confirmation.
5. **Search** — type in the home page search box to find meetings by title, participant, or note text, with matching snippets shown per result.
6. **Export** — hit the export button on a meeting page to download its `.md` file.
7. **Switch themes** — the header button cycles System → Light → Dark; your choice is saved under the `miniutes-theme` key.

### Project structure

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

## 🔐 Privacy and Licensing

- **Your data stays on your machine.** No accounts, no cloud, no telemetry — all meetings, notes, and actions live in a single local SQLite file at `data/miniutes.db` (gitignored).
- The theme preference is stored only in `localStorage` under `miniutes-theme`.
- To start fresh, stop the server and delete `data/miniutes.db` (plus any `-wal` / `-shm` sidecars); the schema is recreated on the next request.
- Miniutes is released under the [MIT License](LICENSE).

## 🤝 Credits

Built with [Next.js](https://nextjs.org/), [React](https://react.dev/), [Tailwind CSS](https://tailwindcss.com/), [better-sqlite3](https://github.com/WiseLibs/better-sqlite3), [zod](https://zod.dev/), and [Vitest](https://vitest.dev/).
