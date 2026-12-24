import type {SqlDatabase} from './database';

const V1 = [
  `CREATE TABLE IF NOT EXISTS tracks (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    track_json TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist)`,
  `CREATE TABLE IF NOT EXISTS downloads (
    id TEXT PRIMARY KEY,
    content_key TEXT NOT NULL UNIQUE,
    track_json TEXT NOT NULL,
    status TEXT NOT NULL,
    bytes_written INTEGER NOT NULL DEFAULT 0,
    total_bytes INTEGER,
    native_job_id INTEGER,
    path TEXT,
    partial_path TEXT,
    size_bytes INTEGER,
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    finished_at INTEGER,
    error TEXT,
    verified INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS idx_downloads_status ON downloads(status)`,
  `CREATE INDEX IF NOT EXISTS idx_downloads_created ON downloads(created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS favourites (
    track_id TEXT PRIMARY KEY,
    added_at INTEGER NOT NULL,
    track_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS playlists (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS playlist_tracks (
    playlist_id TEXT NOT NULL,
    track_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    added_at INTEGER NOT NULL,
    PRIMARY KEY (playlist_id, track_id),
    FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_playlist_tracks ON playlist_tracks(playlist_id, position)`,
  `CREATE TABLE IF NOT EXISTS recent_plays (
    track_id TEXT PRIMARY KEY,
    played_at INTEGER NOT NULL,
    track_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS search_history (
    id TEXT PRIMARY KEY,
    query TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_search_history ON search_history(created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
];

export async function migrateDatabase(database: SqlDatabase): Promise<void> {
  await database.execute('PRAGMA journal_mode = WAL');
  await database.execute('PRAGMA foreign_keys = ON');
  await database.execute(
    'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)',
  );
  const result = await database.execute(
    'SELECT COALESCE(MAX(version), 0) AS version FROM schema_migrations',
  );
  const current = Number(result.rows[0]?.version ?? 0);

  if (current < 1) {
    for (const statement of V1) {
      await database.execute(statement);
    }
    await database.execute('INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)', [
      1,
      Date.now(),
    ]);
  }
}
