export type MusicSource =
  | 'youtube'
  | 'jamendo'
  | 'fma'
  | 'internetarchive'
  | 'ccmixter'
  | 'openverse';

export type SourceKind = 'streaming' | 'downloadable';

export type GenreId =
  | 'afrobeats'
  | 'amapiano'
  | 'gospel'
  | 'hiphop'
  | 'rnb'
  | 'pop'
  | 'instrumental'
  | 'electronic';

export const GENRES: GenreId[] = [
  'afrobeats',
  'amapiano',
  'gospel',
  'hiphop',
  'rnb',
  'pop',
  'instrumental',
  'electronic',
];

/**
 * A download offer is only ever attached to a track when the source explicitly
 * permits downloading. YouTube tracks never carry one.
 */
export interface DownloadOffer {
  /** Direct file URL supplied by the catalogue. */
  url: string;
  /** File container/extension, e.g. mp3, flac, ogg, m4a. */
  format: string;
  /** File size in bytes when the catalogue reports it. */
  sizeBytes?: number;
  /** Human readable licence, e.g. "CC BY 4.0". */
  licenseName: string;
  /** Link to the licence deed. */
  licenseUrl?: string;
  /** Attribution the listener must keep when required by the licence. */
  attribution: string;
  /** Whether the catalogue allows downloading this file. Always true here. */
  allowsDownload: true;
  /** Extra note shown in the licence sheet. */
  note?: string;
}

export interface MusicTrack {
  /** Stable id, always `${source}:${sourceId}`. */
  id: string;
  source: MusicSource;
  sourceId: string;
  title: string;
  artist: string;
  album?: string;
  durationSec?: number;
  artwork?: string;
  /** Canonical page for attribution / "open in source". */
  sourceUrl: string;
  kind: SourceKind;
  genre?: string;
  tags?: string[];
  channelTitle?: string;
  channelId?: string;
  publishedAt?: string;
  /** Present only when the source permits a legal download. */
  download?: DownloadOffer;
  /** YouTube embeds that are disabled by the uploader cannot be played. */
  embeddable?: boolean;
  /** Non-fatal note surfaced in the UI (e.g. "Stream only — no download"). */
  note?: string;
}

export type SourceFilter = 'all' | 'youtube' | 'downloadable';

export interface SearchQuery {
  text: string;
  genre?: GenreId | 'all';
  source?: SourceFilter;
  limit?: number;
}

export interface ProviderResult {
  source: MusicSource;
  tracks: MusicTrack[];
  /** Present when the provider could not be reached or is not configured. */
  error?: string;
  /** Present when the provider has no API key configured. */
  unconfigured?: boolean;
}

export interface UnifiedSearchResult {
  query: string;
  tracks: MusicTrack[];
  bySource: ProviderResult[];
  errors: {source: MusicSource; message: string}[];
  total: number;
}
