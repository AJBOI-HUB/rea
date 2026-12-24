import {env} from '../../config/env';
import type {MusicTrack} from '../../types/music';
import {requestJson, ProviderError} from '../http';
import {buildGenreQuery, matchesGenre} from '../search/genre';
import type {CatalogProvider, CatalogSearchOptions} from './types';

interface JamendoTrack {
  id?: string | number;
  name?: string;
  duration?: string | number;
  artist_name?: string;
  album_name?: string;
  album_image?: string;
  audio?: string;
  audio_download?: string;
  license_url?: string;
  license_ccsa?: string;
  license_ccnd?: string;
  musicinfo?: {tags?: string[]; genres?: string[]};
}

interface JamendoResponse {
  headers?: {status?: string; warnings?: string; errmsg?: string};
  results?: JamendoTrack[];
}

function licenseName(track: JamendoTrack): string {
  const url = track.license_url ?? '';
  const match = /licenses\/([a-z-]+)\/(?:(\d+\.\d+))?/i.exec(url);
  if (match) {
    const code = match[1].toUpperCase();
    const version = match[2] ?? '';
    return `CC ${code}${version ? ` ${version}` : ''}`.trim();
  }
  if (track.license_ccnd) return 'CC BY-ND';
  if (track.license_ccsa) return 'CC BY-SA';
  return 'Creative Commons';
}

function isHttpUrl(value?: string): value is string {
  return Boolean(value && /^https?:\/\//i.test(value));
}

function formatFromUrl(url: string): string {
  const match = /\.([a-z0-9]{2,4})(?:\?|#|$)/i.exec(url);
  return match ? match[1].toLowerCase() : 'mp3';
}

export function parseJamendo(payload: unknown): MusicTrack[] {
  const data = payload as JamendoResponse | JamendoTrack[];
  const results = Array.isArray(data) ? data : data.results ?? [];
  if (!Array.isArray(results)) return [];

  return results
    .filter((item): item is JamendoTrack => Boolean(item && item.id != null))
    .map(item => {
      const sourceId = String(item.id);
      const artist = item.artist_name?.trim() || 'Unknown artist';
      const title = item.name?.trim() || 'Untitled';
      const license = licenseName(item);
      const attribution = `${artist} — ${title}${item.album_name ? ` (${item.album_name})` : ''} · Jamendo · ${license}`;
      const downloadUrl = isHttpUrl(item.audio_download) ? item.audio_download : undefined;

      const track: MusicTrack = {
        id: `jamendo:${sourceId}`,
        source: 'jamendo',
        sourceId,
        title,
        artist,
        album: item.album_name?.trim() || undefined,
        durationSec: item.duration ? Number(item.duration) : undefined,
        artwork: item.album_image || undefined,
        sourceUrl: `https://www.jamendo.com/track/${sourceId}`,
        kind: downloadUrl ? 'downloadable' : 'streaming',
        tags: item.musicinfo?.tags,
        genre: item.musicinfo?.genres?.[0],
        note: downloadUrl ? undefined : 'Streaming only — Jamendo returned no download URL',
        download: downloadUrl
          ? {
              url: downloadUrl,
              format: formatFromUrl(downloadUrl),
              licenseName: license,
              licenseUrl: item.license_url,
              attribution,
              allowsDownload: true,
            }
          : undefined,
      };
      return track;
    })
    .filter(track => track.title && track.artist);
}

export class JamendoProvider implements CatalogProvider {
  readonly source = 'jamendo' as const;
  readonly label = 'Jamendo';
  readonly requiresKey = true;

  isConfigured(): boolean {
    return env.jamendoClientId.length > 0;
  }

  async search({query, genre = 'all', limit = 20, signal}: CatalogSearchOptions): Promise<MusicTrack[]> {
    if (!this.isConfigured()) {
      throw new ProviderError(
        'jamendo',
        'Add JAMENDO_CLIENT_ID to .env to search Jamendo',
        false,
      );
    }
    const payload = await requestJson<JamendoResponse>('jamendo', {
      method: 'GET',
      url: 'https://api.jamendo.com/v3.0/tracks/',
      signal,
      params: {
        client_id: env.jamendoClientId,
        format: 'json',
        limit: Math.min(Math.max(limit, 1), 50),
        search: buildGenreQuery(query, genre),
        include: 'artist+album+musicinfo',
        audioformat: 'mp32',
        lang: 'en',
      },
    });
    if (payload?.headers?.status === 'failed') {
      throw new ProviderError('jamendo', payload.headers.errmsg ?? 'Jamendo request failed');
    }
    return parseJamendo(payload).filter(track => matchesGenre(track, genre));
  }
}
