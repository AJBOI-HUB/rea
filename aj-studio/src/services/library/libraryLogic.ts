import type {FavouriteEntry, Playlist, RecentEntry} from '../../types/library';
import type {MusicTrack} from '../../types/music';
import {makeId} from '../../utils/id';

export const MAX_RECENT = 60;

export function createPlaylist(name: string, now = Date.now(), description?: string): Playlist {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Playlist name cannot be empty');
  return {
    id: makeId('pl'),
    name: trimmed.slice(0, 60),
    description: description?.trim().slice(0, 200) || undefined,
    createdAt: now,
    updatedAt: now,
    trackIds: [],
  };
}

export function findPlaylist(playlists: Playlist[], id: string): Playlist | undefined {
  return playlists.find(playlist => playlist.id === id);
}

export function addTrackToPlaylist(
  playlists: Playlist[],
  playlistId: string,
  trackId: string,
  position?: number,
): Playlist[] {
  return playlists.map(playlist => {
    if (playlist.id !== playlistId) return playlist;
    const withoutDuplicate = playlist.trackIds.filter(id => id !== trackId);
    const index = position == null ? withoutDuplicate.length : Math.max(0, Math.min(position, withoutDuplicate.length));
    const trackIds = [...withoutDuplicate];
    trackIds.splice(index, 0, trackId);
    return {...playlist, trackIds, updatedAt: Date.now()};
  });
}

export function removeTrackFromPlaylist(
  playlists: Playlist[],
  playlistId: string,
  trackId: string,
): Playlist[] {
  return playlists.map(playlist =>
    playlist.id === playlistId
      ? {...playlist, trackIds: playlist.trackIds.filter(id => id !== trackId), updatedAt: Date.now()}
      : playlist,
  );
}

export function movePlaylistTrack(
  playlists: Playlist[],
  playlistId: string,
  from: number,
  to: number,
): Playlist[] {
  return playlists.map(playlist => {
    if (playlist.id !== playlistId) return playlist;
    const trackIds = [...playlist.trackIds];
    if (from < 0 || from >= trackIds.length) return playlist;
    const [moved] = trackIds.splice(from, 1);
    trackIds.splice(Math.max(0, Math.min(to, trackIds.length)), 0, moved);
    return {...playlist, trackIds, updatedAt: Date.now()};
  });
}

export function renamePlaylist(
  playlists: Playlist[],
  playlistId: string,
  name: string,
  description?: string,
): Playlist[] {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Playlist name cannot be empty');
  return playlists.map(playlist =>
    playlist.id === playlistId
      ? {
          ...playlist,
          name: trimmed.slice(0, 60),
          description: description?.trim().slice(0, 200) || undefined,
          updatedAt: Date.now(),
        }
      : playlist,
  );
}

export function deletePlaylist(playlists: Playlist[], playlistId: string): Playlist[] {
  return playlists.filter(playlist => playlist.id !== playlistId);
}

export function toggleFavourite(
  favourites: FavouriteEntry[],
  track: MusicTrack,
  now = Date.now(),
): {favourites: FavouriteEntry[]; active: boolean} {
  const existing = favourites.find(entry => entry.track.id === track.id);
  if (existing) {
    return {favourites: favourites.filter(entry => entry.track.id !== track.id), active: false};
  }
  return {
    favourites: [{track, addedAt: now}, ...favourites],
    active: true,
  };
}

export function recordRecent(
  recent: RecentEntry[],
  track: MusicTrack,
  now = Date.now(),
  max = MAX_RECENT,
): RecentEntry[] {
  const withoutTrack = recent.filter(entry => entry.track.id !== track.id);
  return [{track, playedAt: now}, ...withoutTrack].slice(0, max);
}

export interface ArtistSummary {
  name: string;
  trackCount: number;
  artwork?: string;
  trackIds: string[];
}

export function deriveArtists(tracks: MusicTrack[]): ArtistSummary[] {
  const map = new Map<string, ArtistSummary>();
  for (const track of tracks) {
    const name = track.artist?.trim() || 'Unknown artist';
    const current = map.get(name);
    if (current) {
      current.trackCount += 1;
      current.trackIds.push(track.id);
      current.artwork = current.artwork ?? track.artwork;
    } else {
      map.set(name, {
        name,
        trackCount: 1,
        artwork: track.artwork,
        trackIds: [track.id],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.trackCount - a.trackCount || a.name.localeCompare(b.name));
}

export interface AlbumSummary {
  name: string;
  artist: string;
  trackCount: number;
  artwork?: string;
  trackIds: string[];
}

export function deriveAlbums(tracks: MusicTrack[]): AlbumSummary[] {
  const map = new Map<string, AlbumSummary>();
  for (const track of tracks) {
    const name = track.album?.trim();
    if (!name) continue;
    const key = `${name.toLowerCase()}::${track.artist.toLowerCase()}`;
    const current = map.get(key);
    if (current) {
      current.trackCount += 1;
      current.trackIds.push(track.id);
      current.artwork = current.artwork ?? track.artwork;
    } else {
      map.set(key, {
        name,
        artist: track.artist,
        trackCount: 1,
        artwork: track.artwork,
        trackIds: [track.id],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.trackCount - a.trackCount);
}

/** Storage totals derived from verified, completed downloads only. */
export function summariseStorage(
  downloads: {track: MusicTrack; sizeBytes?: number}[],
): {trackCount: number; totalBytes: number; byFormat: {format: string; count: number; bytes: number}[]} {
  const byFormat = new Map<string, {count: number; bytes: number}>();
  let totalBytes = 0;
  for (const download of downloads) {
    const bytes = download.sizeBytes ?? 0;
    totalBytes += bytes;
    const format = (download.track.download?.format ?? 'unknown').toLowerCase();
    const current = byFormat.get(format) ?? {count: 0, bytes: 0};
    byFormat.set(format, {count: current.count + 1, bytes: current.bytes + bytes});
  }
  return {
    trackCount: downloads.length,
    totalBytes,
    byFormat: Array.from(byFormat.entries())
      .map(([format, value]) => ({format, ...value}))
      .sort((a, b) => b.bytes - a.bytes),
  };
}
