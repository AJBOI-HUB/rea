import type {MusicTrack} from './music';

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  createdAt: number;
  updatedAt: number;
  trackIds: string[];
}

export interface FavouriteEntry {
  track: MusicTrack;
  addedAt: number;
}

export interface RecentEntry {
  track: MusicTrack;
  playedAt: number;
}

export interface SearchHistoryEntry {
  id: string;
  query: string;
  createdAt: number;
}

export type LibraryTab = 'downloads' | 'favourites' | 'playlists' | 'recent' | 'artists' | 'albums';

export interface LibraryState {
  downloads: MusicTrack[];
  favourites: FavouriteEntry[];
  playlists: Playlist[];
  recent: RecentEntry[];
}
