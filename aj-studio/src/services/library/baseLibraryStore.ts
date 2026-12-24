import type {FavouriteEntry, Playlist, RecentEntry} from '../../types/library';
import type {MusicTrack} from '../../types/music';
import {
  MAX_RECENT,
  addTrackToPlaylist,
  createPlaylist,
  deletePlaylist,
  findPlaylist,
  movePlaylistTrack,
  recordRecent,
  removeTrackFromPlaylist,
  renamePlaylist,
  toggleFavourite,
} from './libraryLogic';

type Listener = () => void;

/**
 * In-memory library state with write-through persistence.
 *
 * All playlist/favourite/history rules live here and are unit tested through
 * `MemoryLibraryStore`; `SqlLibraryStore` only supplies the persistence hooks.
 */
export abstract class BaseLibraryStore {
  private favourites: FavouriteEntry[] = [];
  private playlists: Playlist[] = [];
  private recent: RecentEntry[] = [];
  private readonly trackCache = new Map<string, MusicTrack>();
  private readonly listeners = new Set<Listener>();
  private readyPromise: Promise<void> | null = null;
  private generation = 0;

  protected abstract hydrate(): Promise<void>;
  protected abstract persistTrack(track: MusicTrack): Promise<void>;
  protected abstract persistFavourite(track: MusicTrack, addedAt: number): Promise<void>;
  protected abstract deleteFavourite(trackId: string): Promise<void>;
  protected abstract persistPlaylist(playlist: Playlist): Promise<void>;
  protected abstract persistRecent(track: MusicTrack, playedAt: number): Promise<void>;

  async init(): Promise<void> {
    if (!this.readyPromise) {
      this.readyPromise = this.hydrate();
    }
    await this.readyPromise;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getFavourites(): FavouriteEntry[] {
    return [...this.favourites];
  }

  getFavouriteTracks(): MusicTrack[] {
    return this.favourites.map(entry => entry.track);
  }

  isFavourite(trackId: string): boolean {
    return this.favourites.some(entry => entry.track.id === trackId);
  }

  getPlaylists(): Playlist[] {
    return [...this.playlists].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  getPlaylist(id: string): Playlist | undefined {
    return findPlaylist(this.playlists, id);
  }

  getPlaylistTracks(id: string, lookup?: (trackId: string) => MusicTrack | undefined): MusicTrack[] {
    const playlist = this.getPlaylist(id);
    if (!playlist) return [];
    const resolve = lookup ?? ((trackId: string) => this.getTrack(trackId));
    return playlist.trackIds
      .map(trackId => resolve(trackId))
      .filter((track): track is MusicTrack => Boolean(track));
  }

  getTrack(trackId: string): MusicTrack | undefined {
    return this.trackCache.get(trackId);
  }

  protected async rememberTrack(track: MusicTrack): Promise<void> {
    this.trackCache.set(track.id, track);
    await this.persistTrack(track);
  }

  getRecent(): RecentEntry[] {
    return [...this.recent];
  }

  async toggleFavourite(track: MusicTrack): Promise<boolean> {
    await this.init();
    const {favourites, active} = toggleFavourite(this.favourites, track);
    this.favourites = favourites;
    if (active) {
      await this.rememberTrack(track);
      await this.persistFavourite(track, Date.now());
    } else {
      await this.deleteFavourite(track.id);
    }
    this.notify();
    return active;
  }

  async createPlaylist(name: string, description?: string): Promise<Playlist> {
    await this.init();
    const playlist = createPlaylist(name, Date.now(), description);
    this.playlists = [...this.playlists, playlist];
    await this.persistPlaylist(playlist);
    this.notify();
    return playlist;
  }

  async renamePlaylist(id: string, name: string, description?: string): Promise<void> {
    await this.init();
    const existing = findPlaylist(this.playlists, id);
    if (!existing) throw new Error('Playlist not found');
    this.playlists = renamePlaylist(this.playlists, id, name, description);
    const updated = findPlaylist(this.playlists, id);
    if (updated) await this.persistPlaylist(updated);
    this.notify();
  }

  async deletePlaylist(id: string): Promise<void> {
    await this.init();
    this.playlists = deletePlaylist(this.playlists, id);
    await this.deletePlaylistRecord(id);
    this.notify();
  }

  async addTrackToPlaylist(playlistId: string, track: MusicTrack, position?: number): Promise<void> {
    await this.init();
    if (!findPlaylist(this.playlists, playlistId)) throw new Error('Playlist not found');
    await this.rememberTrack(track);
    this.playlists = addTrackToPlaylist(this.playlists, playlistId, track.id, position);
    const updated = findPlaylist(this.playlists, playlistId);
    if (updated) await this.persistPlaylist(updated);
    this.notify();
  }

  async removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<void> {
    await this.init();
    this.playlists = removeTrackFromPlaylist(this.playlists, playlistId, trackId);
    const updated = findPlaylist(this.playlists, playlistId);
    if (updated) await this.persistPlaylist(updated);
    this.notify();
  }

  async movePlaylistTrack(playlistId: string, from: number, to: number): Promise<void> {
    await this.init();
    this.playlists = movePlaylistTrack(this.playlists, playlistId, from, to);
    const updated = findPlaylist(this.playlists, playlistId);
    if (updated) await this.persistPlaylist(updated);
    this.notify();
  }

  async recordPlay(track: MusicTrack): Promise<void> {
    await this.init();
    const playedAt = Date.now();
    this.recent = recordRecent(this.recent, track, playedAt, MAX_RECENT);
    await this.rememberTrack(track);
    await this.persistRecent(track, playedAt);
    this.notify();
  }

  async clearRecent(): Promise<void> {
    await this.init();
    this.recent = [];
    await this.clearRecentRecords();
    this.notify();
  }

  protected seedTrackCache(tracks: MusicTrack[]): void {
    for (const track of tracks) this.trackCache.set(track.id, track);
  }

  protected setFavourites(entries: FavouriteEntry[]): void {
    for (const entry of entries) this.trackCache.set(entry.track.id, entry.track);
    this.favourites = entries.sort((a, b) => b.addedAt - a.addedAt);
  }

  protected setPlaylists(playlists: Playlist[]): void {
    this.playlists = playlists;
  }

  protected setRecent(entries: RecentEntry[]): void {
    for (const entry of entries) this.trackCache.set(entry.track.id, entry.track);
    this.recent = entries.sort((a, b) => b.playedAt - a.playedAt).slice(0, MAX_RECENT);
  }

  protected abstract deletePlaylistRecord(id: string): Promise<void>;
  protected abstract clearRecentRecords(): Promise<void>;

  protected notify(): void {
    this.generation += 1;
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // A broken subscriber must not break the library write path.
      }
    }
  }

  get generationCount(): number {
    return this.generation;
  }
}
