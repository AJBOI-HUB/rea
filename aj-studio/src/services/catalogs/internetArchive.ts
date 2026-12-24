import {env} from '../../config/env';
import type {DownloadOffer, MusicTrack} from '../../types/music';
import {requestJson} from '../http';
import {buildGenreQuery, matchesGenre} from '../search/genre';
import type {CatalogProvider, CatalogSearchOptions} from './types';

export interface ArchiveSearchDoc {
  identifier?: string;
  title?: string;
  creator?: string | string[];
  licenseurl?: string;
  downloads?: number;
  date?: string;
}

export interface ArchiveFile {
  name?: string;
  format?: string;
  size?: string | number;
  source?: string;
  title?: string;
}

export interface ArchiveMetadata {
  metadata?: {
    title?: string;
    creator?: string | string[];
    licenseurl?: string;
    date?: string;
    collection?: string | string[];
    subject?: string | string[];
  };
  files?: ArchiveFile[];
}

interface ArchiveSearchResponse {
  response?: {docs?: ArchiveSearchDoc[]; numFound?: number};
}

const AUDIO_EXTENSIONS = ['mp3', 'flac', 'ogg', 'oga', 'm4a'];
const AUDIO_FORMAT_PATTERN = /(mpeg|mp3|flac|vorbis|ogg|alac|aac)/i;

export function parseArchiveSearch(payload: unknown): ArchiveSearchDoc[] {
  const data = payload as ArchiveSearchResponse;
  const docs = data?.response?.docs;
  return Array.isArray(docs) ? docs : [];
}

export function pickArchiveAudioFile(files: ArchiveFile[] | undefined): ArchiveFile | undefined {
  if (!Array.isArray(files)) return undefined;
  const audio = files.filter(file => {
    if (!file.name) return false;
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!AUDIO_EXTENSIONS.includes(extension)) return false;
    return AUDIO_FORMAT_PATTERN.test(file.format ?? extension) || true;
  });
  if (audio.length === 0) return undefined;
  const preference = ['mp3', 'ogg', 'flac', 'm4a'];
  return audio.sort((a, b) => {
    const aExt = a.name!.split('.').pop()?.toLowerCase() ?? '';
    const bExt = b.name!.split('.').pop()?.toLowerCase() ?? '';
    return preference.indexOf(aExt) - preference.indexOf(bExt);
  })[0];
}

export function archiveLicenseName(licenseUrl?: string): string | undefined {
  if (!licenseUrl) return undefined;
  const lower = licenseUrl.toLowerCase();
  if (lower.includes('publicdomain') || lower.includes('zero/1.0') || lower.includes('cc0')) {
    return 'Public Domain / CC0';
  }
  const match = /licenses\/([a-z-]+)\/(\d+\.\d+)/i.exec(licenseUrl);
  if (match) {
    const code = match[1].toUpperCase();
    return `CC ${code} ${match[2]}`;
  }
  return 'Creative Commons';
}

function joinName(value?: string | string[]): string | undefined {
  if (!value) return undefined;
  return Array.isArray(value) ? value.join(', ') : value;
}

export function buildArchiveDownload(
  identifier: string,
  file: ArchiveFile,
  licenseUrl?: string,
): DownloadOffer | undefined {
  const license = archiveLicenseName(licenseUrl);
  if (!license || !file.name) return undefined;
  const base = env.internetArchiveBaseUrl.replace(/\/$/, '');
  const url = `${base}/download/${encodeURIComponent(identifier)}/${encodeURIComponent(file.name)}`;
  const format = file.name.split('.').pop()?.toLowerCase() ?? 'mp3';
  const sizeBytes = file.size ? Number(file.size) : undefined;
  return {
    url,
    format,
    sizeBytes: Number.isFinite(sizeBytes) && (sizeBytes ?? 0) > 0 ? sizeBytes : undefined,
    licenseName: license,
    licenseUrl: licenseUrl,
    attribution: `Item ${identifier} on Internet Archive · ${license}`,
    allowsDownload: true,
  };
}

export class InternetArchiveProvider implements CatalogProvider {
  readonly source = 'internetarchive' as const;
  readonly label = 'Internet Archive';
  readonly requiresKey = false;

  isConfigured(): boolean {
    return true;
  }

  async search({query, genre = 'all', limit = 20, signal}: CatalogSearchOptions): Promise<MusicTrack[]> {
    const base = env.internetArchiveBaseUrl.replace(/\/$/, '');
    const search = await requestJson<ArchiveSearchResponse>('internetarchive', {
      method: 'GET',
      url: `${base}/advancedsearch.php`,
      signal,
      params: {
        q: `${buildGenreQuery(query, genre)} AND mediatype:audio AND -collection:opensource_audio`,
        'fl[]': ['identifier', 'title', 'creator', 'licenseurl', 'downloads', 'date'],
        rows: Math.min(Math.max(limit, 1), 30),
        page: 1,
        output: 'json',
      },
    });

    const docs = parseArchiveSearch(search).filter(doc => doc.identifier);
    const wanted = docs.slice(0, Math.min(limit, 12));

    const tracks = await Promise.all(
      wanted.map(async doc => {
        try {
          const metadata = await requestJson<ArchiveMetadata>('internetarchive', {
            method: 'GET',
            url: `${base}/metadata/${encodeURIComponent(doc.identifier as string)}`,
            signal,
          });
          const file = pickArchiveAudioFile(metadata.files);
          if (!file) return undefined;
          const licenseUrl =
            metadata.metadata?.licenseurl ?? doc.licenseurl ?? undefined;
          const license = archiveLicenseName(licenseUrl);
          const artist =
            joinName(metadata.metadata?.creator) ??
            joinName(doc.creator) ??
            'Internet Archive';
          const title =
            joinName(metadata.metadata?.title) ?? joinName(doc.title) ?? doc.identifier!;
          const download = license ? buildArchiveDownload(doc.identifier as string, file, licenseUrl) : undefined;
          const track: MusicTrack = {
            id: `internetarchive:${doc.identifier}`,
            source: 'internetarchive',
            sourceId: doc.identifier as string,
            title,
            artist,
            artwork: `${base}/services/img/${encodeURIComponent(doc.identifier as string)}`,
            sourceUrl: `${base}/details/${encodeURIComponent(doc.identifier as string)}`,
            kind: download ? 'downloadable' : 'streaming',
            genre: joinName(metadata.metadata?.collection),
            tags: Array.isArray(metadata.metadata?.subject)
              ? (metadata.metadata?.subject as string[])
              : undefined,
            note: download
              ? undefined
              : 'No licence stated by the uploader — streaming only',
            download,
          };
          return track;
        } catch {
          return undefined;
        }
      }),
    );

    return tracks
      .filter((track): track is MusicTrack => Boolean(track))
      .filter(track => matchesGenre(track, genre));
  }
}
