import type {SqlDatabase} from './database';
import type {FavouriteEntry, Playlist, RecentEntry} from '../../types/library';
import type {MusicTrack} from '../../types/music';
import {BaseLibraryStore} from '../library/baseLibraryStore';

function parseTrack(json: unknown): MusicTrack | undefined {
  try {
    return JSON.parse(String(json)) as MusicTrack;
  } catch {
    return undefined;
  }
}

export class SqlLibraryStore extends BaseLibraryStore {
  constructor(private readonly database: SqlDatabase) {
    super();
  }

  protected async hydrate(): Promise<void> {
    const trackRows = await this.database.execute('SELECT id, track_json FROM tracks');
    const trackMap = new Map<string, MusicTrack>();
    for (const row of trackRows.rows) {
      const track = parseTrack(row.track_json);
      if (track) trackMap.set(String(row.id), track);
    }
    this.seedTrackCache(Array.from(trackMap.values()));

    const favouriteRows = await this.database.execute(
      'SELECT track_id, added_at FROM favourites ORDER BY added_at DESC',
    );
    const favourites: FavouriteEntry[] = [];
    for (const row of favouriteRows.rows) {
      const track = trackMap.get(String(row.track_id));
      if (track) favourites.push({track, addedAt: Number(row.added_at)});
    }
    this.setFavourites(favourites);

    const playlistRows = await this.database.execute(
      'SELECT id, name, description, created_at, updated_at FROM playlists ORDER BY updated_at DESC',
    );
    const itemRows = await this.database.execute(
      'SELECT playlist_id, track_id, position FROM playlist_tracks ORDER BY position ASC',
    );
    const itemsByPlaylist = new Map<string, string[]>();
    for (const row of itemRows.rows) {
      const playlistId = String(row.playlist_id);
      const list = itemsByPlaylist.get(playlistId) ?? [];
      list.push(String(row.track_id));
      itemsByPlaylist.set(playlistId, list);
    }
    const playlists: Playlist[] = playlistRows.rows.map(row => ({
      id: String(row.id),
      name: String(row.name),
      description: row.description == null ? undefined : String(row.description),
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
      trackIds: itemsByPlaylist.get(String(row.id)) ?? [],
    }));
    this.setPlaylists(playlists);

    const recentRows = await this.database.execute(
      'SELECT track_id, played_at FROM recent_plays ORDER BY played_at DESC LIMIT 60',
    );
    const recent: RecentEntry[] = [];
    for (const row of recentRows.rows) {
      const track = trackMap.get(String(row.track_id));
      if (track) recent.push({track, playedAt: Number(row.played_at)});
    }
    this.setRecent(recent);
  }

  protected async persistTrack(track: MusicTrack): Promise<void> {
    await this.database.execute(
      `INSERT OR REPLACE INTO tracks (id, source, title, artist, updated_at, track_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [track.id, track.source, track.title, track.artist, Date.now(), JSON.stringify(track)],
    );
  }

  protected async persistFavourite(track: MusicTrack, addedAt: number): Promise<void> {
    await this.persistTrack(track);
    await this.database.execute(
      'INSERT OR REPLACE INTO favourites (track_id, added_at) VALUES (?, ?)',
      [track.id, addedAt],
    );
  }

  protected async deleteFavourite(trackId: string): Promise<void> {
    await this.database.execute('DELETE FROM favourites WHERE track_id = ?', [trackId]);
  }

  protected async persistPlaylist(playlist: Playlist): Promise<void> {
    const commands: [string, unknown[]][] = [
      [
        'INSERT OR REPLACE INTO playlists (id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        [playlist.id, playlist.name, playlist.description ?? null, playlist.createdAt, playlist.updatedAt],
      ],
      ['DELETE FROM playlist_tracks WHERE playlist_id = ?', [playlist.id]],
    ];
    playlist.trackIds.forEach((trackId, position) => {
      commands.push([
        'INSERT OR REPLACE INTO playlist_tracks (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)',
        [playlist.id, trackId, position, Date.now()],
      ]);
    });
    await this.database.execute('BEGIN');
    for (const [sql, params] of commands) {
      await this.database.execute(sql, params);
    }
    await this.database.execute('COMMIT');
  }

  protected async deletePlaylistRecord(id: string): Promise<void> {
    await this.database.execute('DELETE FROM playlist_tracks WHERE playlist_id = ?', [id]);
    await this.database.execute('DELETE FROM playlists WHERE id = ?', [id]);
  }

  protected async persistRecent(track: MusicTrack, playedAt: number): Promise<void> {
    await this.persistTrack(track);
    await this.database.execute(
      'INSERT OR REPLACE INTO recent_plays (track_id, played_at) VALUES (?, ?)',
      [track.id, playedAt],
    );
    await this.database.execute(
      `DELETE FROM recent_plays WHERE track_id NOT IN (
        SELECT track_id FROM recent_plays ORDER BY played_at DESC LIMIT 60
      )`,
    );
  }

  protected async clearRecentRecords(): Promise<void> {
    await this.database.execute('DELETE FROM recent_plays');
  }
}
