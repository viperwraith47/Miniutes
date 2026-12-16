import { mkdirSync } from "node:fs";
import path from "node:path";

import BetterSqlite3 from "better-sqlite3";

const globalForDatabase = globalThis as unknown as {
  __miniutesDatabase?: BetterSqlite3.Database;
};

const schema = `
  CREATE TABLE IF NOT EXISTS meetings (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    participants TEXT NOT NULL,
    created_at TEXT,
    updated_at TEXT
  );

  CREATE TABLE IF NOT EXISTS notes (
    id TEXT PRIMARY KEY,
    meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    kind TEXT NOT NULL,
    at_seconds INTEGER,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS actions (
    id TEXT PRIMARY KEY,
    meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    owner TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    note_id TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS notes_meeting_created_idx
    ON notes(meeting_id, created_at);
  CREATE INDEX IF NOT EXISTS actions_meeting_idx
    ON actions(meeting_id);
`;

export function getDatabase(): BetterSqlite3.Database {
  const cached = globalForDatabase.__miniutesDatabase;
  if (cached?.open) {
    return cached;
  }

  const dataDirectory =
    process.env.MINIUTES_DATA_DIR ?? path.join(process.cwd(), "data");
  mkdirSync(dataDirectory, { recursive: true });

  const database = new BetterSqlite3(path.join(dataDirectory, "miniutes.db"));
  database.pragma("foreign_keys = ON");
  database.pragma("journal_mode = WAL");
  database.exec(schema);
  globalForDatabase.__miniutesDatabase = database;

  return database;
}
