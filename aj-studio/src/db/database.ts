export type SqlValue = string | number | null;

/** The slice of SQLite the app uses, so tests can run the same SQL in Node. */
export type Database = {
  exec(sql: string): void;
  run(sql: string, params?: SqlValue[]): void;
  all<Row>(sql: string, params?: SqlValue[]): Row[];
  transaction(work: () => void): void;
};

const MIGRATIONS = [
  `
  CREATE TABLE tracks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    album TEXT,
    genre TEXT,
    data TEXT NOT NULL
  ) WITHOUT ROWID;

  CREATE TABLE downloads (
    track_id TEXT PRIMARY KEY REFERENCES tracks(id),
    status TEXT NOT NULL,
    file_name TEXT NOT NULL,
    artwork_file TEXT,
    bytes INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER,
    error_code TEXT,
    error_message TEXT,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  ) WITHOUT ROWID;
  CREATE INDEX downloads_by_status ON downloads(status, completed_at);

  CREATE TABLE download_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    track_id TEXT NOT NULL,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    event TEXT NOT NULL,
    detail TEXT,
    at INTEGER NOT NULL
  );
  CREATE INDEX history_by_time ON download_history(at);

  CREATE TABLE favourites (
    track_id TEXT PRIMARY KEY REFERENCES tracks(id),
    at INTEGER NOT NULL
  ) WITHOUT ROWID;

  CREATE TABLE plays (
    track_id TEXT PRIMARY KEY REFERENCES tracks(id),
    last_at INTEGER NOT NULL,
    count INTEGER NOT NULL
  ) WITHOUT ROWID;
  CREATE INDEX plays_by_time ON plays(last_at);

  CREATE TABLE playlists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE playlist_tracks (
    playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
    track_id TEXT NOT NULL REFERENCES tracks(id),
    position INTEGER NOT NULL,
    PRIMARY KEY (playlist_id, track_id)
  ) WITHOUT ROWID;

  CREATE TABLE recent_searches (
    query TEXT PRIMARY KEY COLLATE NOCASE,
    at INTEGER NOT NULL
  ) WITHOUT ROWID;

  CREATE TABLE cache (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    at INTEGER NOT NULL
  ) WITHOUT ROWID;

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  ) WITHOUT ROWID;
  `,
];

export function migrate(db: Database): void {
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  const version =
    db.all<{ user_version: number }>("PRAGMA user_version")[0]?.user_version ??
    0;
  for (let next = version; next < MIGRATIONS.length; next++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[next]!);
      db.exec(`PRAGMA user_version = ${next + 1}`);
    });
  }
}
