import type { Track } from "../domain/types";
import type { Database } from "./database";

export type DownloadStatus =
  | "queued"
  | "running"
  | "paused"
  | "waiting"
  | "completed"
  | "failed";

export type DownloadRecord = {
  track: Track;
  status: DownloadStatus;
  fileName: string;
  artworkFile: string | null;
  bytes: number;
  total: number;
  durationMs: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: number;
  completedAt: number | null;
};

export type HistoryEvent =
  | "completed"
  | "added"
  | "failed"
  | "cancelled"
  | "deleted";

export type HistoryEntry = {
  id: number;
  trackId: string;
  title: string;
  artist: string;
  event: HistoryEvent;
  detail: string | null;
  at: number;
};

export type Playlist = {
  id: number;
  name: string;
  description: string;
  count: number;
  downloaded: number;
  /** A few tracks for the cover. */
  covers: Track[];
};

type TrackRow = { data: string };
const toTrack = (row: TrackRow) => JSON.parse(row.data) as Track;

type DownloadRow = TrackRow & {
  status: DownloadStatus;
  file_name: string;
  artwork_file: string | null;
  bytes: number;
  total: number;
  duration_ms: number | null;
  error_code: string | null;
  error_message: string | null;
  created_at: number;
  completed_at: number | null;
};

const HISTORY_LIMIT = 500;
const CACHE_LIMIT = 200;

/** Every query the app makes. Nothing else writes SQL. */
export class Repository {
  constructor(private readonly db: Database) {}

  // Tracks

  saveTrack(track: Track): void {
    this.db.run(
      `INSERT INTO tracks (id, title, artist, album, genre, data) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET title = excluded.title, artist = excluded.artist,
         album = excluded.album, genre = excluded.genre, data = excluded.data`,
      [
        track.id,
        track.title,
        track.artist,
        track.album,
        track.genre,
        JSON.stringify(track),
      ],
    );
  }

  tracksById(ids: string[]): Map<string, Track> {
    if (ids.length === 0) return new Map();
    const rows = this.db.all<TrackRow>(
      `SELECT data FROM tracks WHERE id IN (SELECT value FROM json_each(?))`,
      [JSON.stringify(ids)],
    );
    return new Map(
      rows.map((row) => {
        const track = toTrack(row);
        return [track.id, track];
      }),
    );
  }

  /** Saved tracks matching every word, for suggestions and offline search. */
  searchSaved(text: string, limit = 30): Track[] {
    const words = text.trim().split(/\s+/).filter(Boolean).slice(0, 8);
    if (words.length === 0) return [];
    const clause = words
      .map(
        () =>
          "(title || ' ' || artist || ' ' || coalesce(album, '') || ' ' || coalesce(genre, '')) LIKE ? ESCAPE '\\'",
      )
      .join(" AND ");
    return this.db
      .all<TrackRow>(`SELECT data FROM tracks WHERE ${clause} LIMIT ?`, [
        ...words.map((word) => `%${word.replace(/[\\%_]/g, "\\$&")}%`),
        limit,
      ])
      .map(toTrack);
  }

  // Downloads

  downloads(): DownloadRecord[] {
    return this.db
      .all<DownloadRow>(
        `SELECT d.*, t.data FROM downloads d JOIN tracks t ON t.id = d.track_id
         ORDER BY coalesce(d.completed_at, d.created_at) DESC`,
      )
      .map((row) => ({
        track: toTrack(row),
        status: row.status,
        fileName: row.file_name,
        artworkFile: row.artwork_file,
        bytes: row.bytes,
        total: row.total,
        durationMs: row.duration_ms,
        errorCode: row.error_code,
        errorMessage: row.error_message,
        createdAt: row.created_at,
        completedAt: row.completed_at,
      }));
  }

  saveDownload(record: DownloadRecord): void {
    this.db.transaction(() => {
      this.saveTrack(record.track);
      this.db.run(
        `INSERT OR REPLACE INTO downloads (track_id, status, file_name, artwork_file, bytes, total,
           duration_ms, error_code, error_message, created_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          record.track.id,
          record.status,
          record.fileName,
          record.artworkFile,
          record.bytes,
          record.total,
          record.durationMs,
          record.errorCode,
          record.errorMessage,
          record.createdAt,
          record.completedAt,
        ],
      );
    });
  }

  removeDownload(trackId: string): void {
    this.db.run("DELETE FROM downloads WHERE track_id = ?", [trackId]);
  }

  addHistory(
    track: Track,
    event: HistoryEvent,
    at: number,
    detail: string | null = null,
  ): void {
    this.db.run(
      `INSERT INTO download_history (track_id, title, artist, event, detail, at) VALUES (?, ?, ?, ?, ?, ?)`,
      [track.id, track.title, track.artist, event, detail, at],
    );
    this.db.run(
      `DELETE FROM download_history WHERE id <=
         (SELECT max(id) FROM download_history) - ${HISTORY_LIMIT}`,
    );
  }

  history(): HistoryEntry[] {
    return this.db.all<HistoryEntry>(
      `SELECT id, track_id AS trackId, title, artist, event, detail, at
       FROM download_history ORDER BY id DESC`,
    );
  }

  clearHistory(): void {
    this.db.run("DELETE FROM download_history");
  }

  // Favourites and listening

  favourites(): Track[] {
    return this.db
      .all<TrackRow>(
        `SELECT t.data FROM favourites f JOIN tracks t ON t.id = f.track_id ORDER BY f.at DESC`,
      )
      .map(toTrack);
  }

  setFavourite(track: Track, favourite: boolean, at: number): void {
    this.db.transaction(() => {
      this.saveTrack(track);
      this.db.run("DELETE FROM favourites WHERE track_id = ?", [track.id]);
      if (favourite) {
        this.db.run("INSERT INTO favourites (track_id, at) VALUES (?, ?)", [
          track.id,
          at,
        ]);
      }
    });
  }

  recordPlay(trackId: string, at: number): void {
    this.db.run(
      `INSERT INTO plays (track_id, last_at, count)
       SELECT id, ?, 1 FROM tracks WHERE id = ?
       ON CONFLICT(track_id) DO UPDATE SET last_at = excluded.last_at, count = count + 1`,
      [at, trackId],
    );
  }

  recentlyPlayed(limit = 50): Track[] {
    return this.db
      .all<TrackRow>(
        `SELECT t.data FROM plays p JOIN tracks t ON t.id = p.track_id ORDER BY p.last_at DESC LIMIT ?`,
        [limit],
      )
      .map(toTrack);
  }

  /** Genres the listener returns to, strongest first. */
  topGenres(limit = 3): string[] {
    return this.db
      .all<{ genre: string }>(
        `SELECT t.genre AS genre, sum(s.weight) AS score FROM (
           SELECT track_id, min(count, 10) AS weight FROM plays
           UNION ALL SELECT track_id, 4 FROM favourites
           UNION ALL SELECT track_id, 2 FROM downloads WHERE status = 'completed'
         ) s JOIN tracks t ON t.id = s.track_id
         WHERE t.genre IS NOT NULL GROUP BY t.genre ORDER BY score DESC LIMIT ?`,
        [limit],
      )
      .map((row) => row.genre);
  }

  // Playlists

  playlists(): Playlist[] {
    const rows = this.db.all<Omit<Playlist, "covers">>(
      `SELECT p.id, p.name, p.description, count(pt.track_id) AS count,
         count(CASE WHEN d.status = 'completed' THEN 1 END) AS downloaded
       FROM playlists p
       LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
       LEFT JOIN downloads d ON d.track_id = pt.track_id
       GROUP BY p.id ORDER BY p.updated_at DESC, p.id DESC`,
    );
    return rows.map((row) => ({
      ...row,
      covers: this.playlistTracks(row.id, 4),
    }));
  }

  playlistTracks(playlistId: number, limit = -1): Track[] {
    return this.db
      .all<TrackRow>(
        `SELECT t.data FROM playlist_tracks pt JOIN tracks t ON t.id = pt.track_id
         WHERE pt.playlist_id = ? ORDER BY pt.position LIMIT ?`,
        [playlistId, limit],
      )
      .map(toTrack);
  }

  createPlaylist(name: string, description: string, at: number): number {
    this.db.run(
      `INSERT INTO playlists (name, description, created_at, updated_at) VALUES (?, ?, ?, ?)`,
      [name, description, at, at],
    );
    return this.db.all<{ id: number }>("SELECT last_insert_rowid() AS id")[0]!
      .id;
  }

  editPlaylist(
    id: number,
    name: string,
    description: string,
    at: number,
  ): void {
    this.db.run(
      "UPDATE playlists SET name = ?, description = ?, updated_at = ? WHERE id = ?",
      [name, description, at, id],
    );
  }

  deletePlaylist(id: number): void {
    this.db.run("DELETE FROM playlists WHERE id = ?", [id]);
  }

  /** Adds tracks to the end, skipping any already there. Returns how many were added. */
  addToPlaylist(id: number, tracks: Track[], at: number): number {
    const count = () =>
      this.db.all<{ n: number }>(
        "SELECT count(*) AS n FROM playlist_tracks WHERE playlist_id = ?",
        [id],
      )[0]!.n;
    const before = count();
    this.db.transaction(() => {
      for (const track of tracks) {
        this.saveTrack(track);
        this.db.run(
          `INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position)
           SELECT ?, ?, coalesce(max(position), 0) + 1 FROM playlist_tracks WHERE playlist_id = ?`,
          [id, track.id, id],
        );
      }
      this.db.run("UPDATE playlists SET updated_at = ? WHERE id = ?", [at, id]);
    });
    return count() - before;
  }

  /** Replaces the order and membership in one step. */
  setPlaylistTracks(id: number, trackIds: string[], at: number): void {
    this.db.transaction(() => {
      this.db.run("DELETE FROM playlist_tracks WHERE playlist_id = ?", [id]);
      trackIds.forEach((trackId, position) =>
        this.db.run(
          "INSERT INTO playlist_tracks (playlist_id, track_id, position) VALUES (?, ?, ?)",
          [id, trackId, position + 1],
        ),
      );
      this.db.run("UPDATE playlists SET updated_at = ? WHERE id = ?", [at, id]);
    });
  }

  // Searches

  recentSearches(): string[] {
    return this.db
      .all<{ query: string }>(
        "SELECT query FROM recent_searches ORDER BY at DESC LIMIT 12",
      )
      .map((row) => row.query);
  }

  addRecentSearch(query: string, at: number): void {
    this.db.run(
      "INSERT OR REPLACE INTO recent_searches (query, at) VALUES (?, ?)",
      [query, at],
    );
  }

  removeRecentSearch(query: string): void {
    this.db.run("DELETE FROM recent_searches WHERE query = ?", [query]);
  }

  clearRecentSearches(): void {
    this.db.run("DELETE FROM recent_searches");
  }

  // Cache and settings

  readCache(key: string): { value: unknown; at: number } | null {
    const row = this.db.all<{ value: string; at: number }>(
      "SELECT value, at FROM cache WHERE key = ?",
      [key],
    )[0];
    return row ? { value: JSON.parse(row.value) as unknown, at: row.at } : null;
  }

  writeCache(key: string, value: unknown, at: number): void {
    this.db.run(
      "INSERT OR REPLACE INTO cache (key, value, at) VALUES (?, ?, ?)",
      [key, JSON.stringify(value), at],
    );
    this.db.run(
      `DELETE FROM cache WHERE key NOT IN (SELECT key FROM cache ORDER BY at DESC LIMIT ${CACHE_LIMIT})`,
    );
  }

  clearCache(): void {
    this.db.run("DELETE FROM cache");
  }

  setting(key: string): string | null {
    return (
      this.db.all<{ value: string }>(
        "SELECT value FROM settings WHERE key = ?",
        [key],
      )[0]?.value ?? null
    );
  }

  setSetting(key: string, value: string): void {
    this.db.run("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", [
      key,
      value,
    ]);
  }
}
