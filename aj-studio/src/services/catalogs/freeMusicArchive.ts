import {env} from '../../config/env';
import type {MusicTrack} from '../../types/music';
import {ProviderError, requestJson} from '../http';
import {buildGenreQuery, matchesGenre} from '../search/genre';
import type {CatalogProvider, CatalogSearchOptions} from './types';

type FmaRow = Record<string, unknown>;

interface FmaResponse {
  results?: FmaRow[];
  error?: string;
}

function str(row: FmaRow, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number') return String(value);
  }
  return undefined;
}

function licenseFromUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const lower = url.toLowerCase();
  if (lower.includes('publicdomain') || lower.includes('cc0') || lower.includes('zero/1.0')) {
    return 'Public Domain / CC0';
  }
  const match = /licenses\/([a-z-]+)\/(\d+\.\d+)/i.exec(url);
  if (match) {
    return `CC ${match[1].toUpperCase()} ${match[2]}`;
  }
  if (/^cc[\s-]/i.test(url)) return url;
  return 'Creative Commons';
}

function isHttpUrl(value?: string): value is string {
  return Boolean(value && /^https?:\/\//i.test(value));
}

function formatFromUrl(url: string): string {
  const match = /\.([a-z0-9]{2,4})(?:\?|#|$)/i.exec(url);
  return match ? match[1].toLowerCase() : 'mp3';
}

export function parseFreeMusicArchive(payload: unknown): MusicTrack[] {
  const data = payload as FmaResponse | FmaRow[];
  const rows = Array.isArray(data) ? data : data.results ?? [];
  if (!Array.isArray(rows)) return [];

  return rows
    .map(row => {
      const sourceId = str(row, 'track_id', 'id') ?? '';
      const title = str(row, 'track_title', 'title', 'name');
      const artist = str(row, 'track_artist_name', 'track_artist', 'artist_name', 'artist');
      if (!sourceId || !title) return undefined;
      const licenseUrl = str(row, 'track_license_url', 'license_url', 'track_license', 'license');
      const license = licenseFromUrl(licenseUrl) ?? str(row, 'track_copyright', 'copyright') ?? 'See source licence';
      const fileUrl = str(row, 'track_file', 'track_download_url', 'download_url', 'track_url');
      const downloadable = isHttpUrl(fileUrl);
      const attribution = `${artist ?? 'Unknown artist'} — ${title} · Free Music Archive · ${license}`;
      const track: MusicTrack = {
        id: `fma:${sourceId}`,
        source: 'fma',
        sourceId,
        title,
        artist: artist ?? 'Unknown artist',
        album: str(row, 'track_album_title', 'album_title', 'album'),
        genre: str(row, 'track_genre', 'genre'),
        artwork: str(row, 'track_image_file', 'album_image_file', 'image'),
        sourceUrl: str(row, 'track_url', 'url') ?? `https://freemusicarchive.org/music/track/${sourceId}`,
        kind: downloadable ? 'downloadable' : 'streaming',
        note: downloadable ? undefined : 'No direct file URL supplied by FMA',
        download:
          downloadable && fileUrl
            ? {
                url: fileUrl,
                format: formatFromUrl(fileUrl),
                licenseName: license,
                licenseUrl: licenseUrl?.startsWith('http') ? licenseUrl : undefined,
                attribution,
                allowsDownload: true,
              }
            : undefined,
      };
      return track;
    })
    .filter((track): track is MusicTrack => Boolean(track))
    .filter(track => track.title && track.artist);
}

export class FreeMusicArchiveProvider implements CatalogProvider {
  readonly source = 'fma' as const;
  readonly label = 'Free Music Archive';
  readonly requiresKey = true;

  isConfigured(): boolean {
    return env.fmaApiKey.length > 0;
  }

  async search({query, genre = 'all', limit = 20, signal}: CatalogSearchOptions): Promise<MusicTrack[]> {
    if (!this.isConfigured()) {
      throw new ProviderError(
        'fma',
        'Add FMA_API_KEY to .env to search the Free Music Archive',
        false,
      );
    }
    const payload = await requestJson<FmaResponse>('fma', {
      method: 'GET',
      url: 'https://freemusicarchive.org/api/get/tracks.json',
      signal,
      params: {
        api_key: env.fmaApiKey,
        search: buildGenreQuery(query, genre),
        limit: Math.min(Math.max(limit, 1), 50),
      },
    });
    if (payload?.error) {
      throw new ProviderError('fma', String(payload.error));
    }
    return parseFreeMusicArchive(payload).filter(track => matchesGenre(track, genre));
  }
}
