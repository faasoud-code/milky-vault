// The search database (SQLite, built into Electron). It lives outside the vault
// (~/.config/milky-vault/index.db) and is only a cache: delete it and it is rebuilt from your notes.
import { rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

/** Bump this when the tables below change; the index is then rebuilt automatically. */
const SCHEMA_VERSION = 2

const SCHEMA = `
  CREATE TABLE notes (
    id TEXT PRIMARY KEY,
    modified REAL NOT NULL,
    title TEXT NOT NULL,
    subject TEXT NOT NULL
  );
  -- Full-text search over the notes. Weighted later: title > tags > subject > body.
  CREATE VIRTUAL TABLE notes_fts USING fts5(
    id UNINDEXED, title, tags, subject, body,
    tokenize = 'unicode61 remove_diacritics 2'
  );
  -- Pieces of notes for "search by meaning"; vector = the model's numbers for the piece.
  CREATE TABLE chunks (
    note_id TEXT NOT NULL,
    idx INTEGER NOT NULL,
    text TEXT NOT NULL,
    model TEXT,
    vector BLOB,
    PRIMARY KEY (note_id, idx)
  );
  CREATE INDEX chunks_pending ON chunks (vector) WHERE vector IS NULL;
`

function create(db: DatabaseSync): void {
  db.exec(`
    DROP TABLE IF EXISTS notes;
    DROP TABLE IF EXISTS notes_fts;
    DROP TABLE IF EXISTS chunks;
    ${SCHEMA}
    PRAGMA user_version = ${SCHEMA_VERSION};
  `)
}

/** Opens (or creates) the index. A damaged file is simply thrown away and rebuilt. */
export function openIndexDb(path: string): DatabaseSync {
  const open = () => {
    const db = new DatabaseSync(path)
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;')
    const row = db.prepare('PRAGMA user_version').get() as { user_version: number }
    if (row.user_version !== SCHEMA_VERSION) create(db)
    return db
  }
  try {
    return open()
  } catch (err) {
    if (path === ':memory:') throw err
    console.warn('[search] index damaged, rebuilding:', (err as Error).message)
    for (const suffix of ['', '-wal', '-shm']) rmSync(path + suffix, { force: true })
    return open()
  }
}
