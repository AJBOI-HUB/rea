import {env} from '../../config/env';
import type {MusicTrack} from '../../types/music';
import {requestJson} from '../http';
import {buildGenreQuery, matchesGenre} from '../search/genre';
import type {CatalogProvider, CatalogSearchOptions} from './types';

interface CcMixterFile {
  file_name?: string;
  file_url?: string;
  download_url?: string;
  file_size?: string | number;
  file_format?: string;
}

interface CcMixterItem {
  upload_id?: string | number;
  upload_name?: string;
  upload_artist?: string;
  upload_extra?: string;
  upload_license?: string;
  upload_released?: string;
  files?: CcMixterFile[] | CcMixterFile;
  tags?: string[] | string;
}

type CcMixterResponse = unknown;

function licenseFromUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const lower = url.toLowerCase();
  if (lower.includes('publicdomain') || lower.includes('cc0') || lower.includes('zero/1.0')) {
    return 'Public Domain / CC0';
  }
  const match = /licenses\/([a-z-]+)\/(\d+\.\d+)/i.exec(url);
  if (match) return `CC ${match[1].toUpperCase()} ${match[2]}`;
  if (/^cc[\s-]/i.test(url)) return url;
  return 'Creative Commons';
}

function isHttpUrl(value?: string): value is string {
  return Boolean(value && /^https?:\/\//i.test(value));
}

function normalizeItems(payload: CcMixterResponse): CcMixterItem[] {
  if (Array.isArray(payload)) return payload as CcMixterItem[];
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    for (const key of ['children', 'results', 'items', 'uploads']) {
      if (Array.isArray(obj[key])) return obj[key] as CcMixterItem[];
    }
  }
  return [];
}

export function parseCcMixter(payload: CcMixterResponse): MusicTrack[] {
  const items = normalizeItems(payload);
  return items
    .map(item => {
      const sourceId = item.upload_id == null ? '' : String(item.upload_id);
      const title = item.upload_name?.trim();
      if (!sourceId || !title) return undefined;
      const artist = item.upload_artist?.trim() || 'ccMixter artist';
      const licenseUrl = item.upload_license || item.upload_extra;
      const license = licenseFromUrl(licenseUrl);
      const files = Array.isArray(item.files) ? item.files : item.files ? [item.files] : [];
      const file = files.find(candidate => isHttpUrl(candidate.download_url || candidate.file_url));
      const fileUrl = file?.download_url || file?.file_url;
      const downloadable = Boolean(fileUrl && license);
      const attribution = `${artist} — ${title} · ccMixter · ${license ?? 'see source'}`;
      const tags = Array.isArray(item.tags) ? item.tags : item.tags ? item.tags.split(',') : undefined;
      const track: MusicTrack = {
        id: `ccmixter:${sourceId}`,
        source: 'ccmixter',
        sourceId,
        title,
        artist,
        artwork: undefined,
        sourceUrl: `https://ccmixter.org/content/${sourceId}`,
        kind: downloadable ? 'downloadable' : 'streaming',
        genre: tags?.[0],
        tags,
        publishedAt: item.upload_released,
        note: downloadable ? undefined : 'No downloadable file or licence supplied by ccMixter',
        download:
          downloadable && fileUrl
            ? {
                url: fileUrl,
                format: (file?.file_format || file?.file_name?.split('.').pop() || 'mp3').toLowerCase(),
                sizeBytes: file?.file_size ? Number(file.file_size) : undefined,
                licenseName: license ?? 'Creative Commons',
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

export class CcMixterProvider implements CatalogProvider {
  readonly source = 'ccmixter' as const;
  readonly label = 'ccMixter';
  readonly requiresKey = false;

  isConfigured(): boolean {
    return true;
  }

  async search({query, genre = 'all', limit = 20, signal}: CatalogSearchOptions): Promise<MusicTrack[]> {
    const payload = await requestJson<CcMixterResponse>('ccmixter', {
      method: 'GET',
      url: `${env.ccmixterBaseUrl.replace(/\/$/, '')}/api/query`,
      signal,
      params: {
        f: 'json',
        tags: buildGenreQuery(query, genre),
        limit: Math.min(Math.max(limit, 1), 50),
      },
    });
    return parseCcMixter(payload).filter(track => matchesGenre(track, genre));
  }
}
