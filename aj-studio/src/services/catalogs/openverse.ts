import {env} from '../../config/env';
import type {MusicTrack} from '../../types/music';
import {requestJson} from '../http';
import {buildGenreQuery, matchesGenre} from '../search/genre';
import type {CatalogProvider, CatalogSearchOptions} from './types';

interface OpenverseAudio {
  id?: string;
  title?: string;
  creator?: string;
  url?: string;
  thumbnail?: string;
  license?: string;
  license_version?: string;
  license_url?: string;
  foreign_landing_url?: string;
  attribution?: string;
  duration?: number;
  filesize?: number;
  filetype?: string;
  category?: string;
  tags?: {name?: string}[];
  source?: string;
}

interface OpenverseResponse {
  results?: OpenverseAudio[];
}

function licenseName(item: OpenverseAudio): string {
  const code = (item.license ?? '').toLowerCase();
  if (code === 'cc0') return 'CC0 1.0';
  if (code === 'pdm') return 'Public Domain Mark';
  if (!code) return 'Open licence';
  const version = item.license_version ? ` ${item.license_version}` : '';
  return `CC ${code.toUpperCase()}${version}`;
}

function formatFromUrl(url: string, filetype?: string): string {
  if (filetype) return filetype.replace(/^\./, '').toLowerCase();
  const match = /\.([a-z0-9]{2,4})(?:\?|#|$)/i.exec(url);
  return match ? match[1].toLowerCase() : 'mp3';
}

export function parseOpenverse(payload: unknown): MusicTrack[] {
  const data = payload as OpenverseResponse | OpenverseAudio[];
  const results = Array.isArray(data) ? data : data.results ?? [];
  if (!Array.isArray(results)) return [];

  return results
    .filter((item): item is OpenverseAudio => Boolean(item && item.id && item.url))
    .map(item => {
      const sourceId = String(item.id);
      const artist = item.creator?.trim() || 'Unknown artist';
      const title = item.title?.trim() || 'Untitled';
      const license = licenseName(item);
      const url = item.url as string;
      const attribution =
        item.attribution?.trim() ||
        `${artist} — ${title} · ${license}${item.foreign_landing_url ? ` · ${item.foreign_landing_url}` : ''}`;
      return {
        id: `openverse:${sourceId}`,
        source: 'openverse' as const,
        sourceId,
        title,
        artist,
        durationSec: item.duration ? Number(item.duration) : undefined,
        artwork: item.thumbnail,
        sourceUrl: item.foreign_landing_url || `https://openverse.org/audio/${sourceId}`,
        kind: 'downloadable' as const,
        genre: item.category,
        tags: (item.tags ?? []).map(tag => tag.name).filter((name): name is string => Boolean(name)),
        download: {
          url,
          format: formatFromUrl(url, item.filetype),
          sizeBytes: item.filesize,
          licenseName: license,
          licenseUrl: item.license_url,
          attribution,
          allowsDownload: true as const,
        },
      };
    })
    .filter(track => track.title && track.artist);
}

export class OpenverseProvider implements CatalogProvider {
  readonly source = 'openverse' as const;
  readonly label = 'Openverse';
  readonly requiresKey = false;

  isConfigured(): boolean {
    return true;
  }

  async search({query, genre = 'all', limit = 20, signal}: CatalogSearchOptions): Promise<MusicTrack[]> {
    const payload = await requestJson<OpenverseResponse>('openverse', {
      method: 'GET',
      url: `${env.openverseBaseUrl.replace(/\/$/, '')}/audio/`,
      signal,
      params: {
        q: buildGenreQuery(query, genre),
        page_size: Math.min(Math.max(limit, 1), 50),
        license_type: 'all-cc',
        mature: false,
      },
    });
    return parseOpenverse(payload).filter(track => matchesGenre(track, genre));
  }
}
