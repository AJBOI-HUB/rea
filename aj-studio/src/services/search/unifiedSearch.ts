import type {
  MusicSource,
  MusicTrack,
  SearchQuery,
  SourceFilter,
  UnifiedSearchResult,
  ProviderResult,
} from '../../types/music';
import {CcMixterProvider} from '../catalogs/ccMixter';
import {FreeMusicArchiveProvider} from '../catalogs/freeMusicArchive';
import {InternetArchiveProvider} from '../catalogs/internetArchive';
import {JamendoProvider} from '../catalogs/jamendo';
import {OpenverseProvider} from '../catalogs/openverse';
import type {CatalogProvider, CatalogSearchOptions} from '../catalogs/types';
import {YouTubeClient} from '../youtube/youtubeApi';

export class YouTubeCatalogProvider implements CatalogProvider {
  readonly source = 'youtube' as const;
  readonly label = 'YouTube';
  readonly requiresKey = true;

  constructor(private readonly client: YouTubeClient = new YouTubeClient()) {}

  isConfigured(): boolean {
    return this.client.isConfigured();
  }

  async search({query, genre = 'all', limit = 20, signal}: CatalogSearchOptions): Promise<MusicTrack[]> {
    const result = await this.client.search({query, genre, limit, signal});
    return result.tracks;
  }
}

export const catalogProviders: CatalogProvider[] = [
  new JamendoProvider(),
  new OpenverseProvider(),
  new InternetArchiveProvider(),
  new FreeMusicArchiveProvider(),
  new CcMixterProvider(),
];

export const allProviders: CatalogProvider[] = [new YouTubeCatalogProvider(), ...catalogProviders];

export function providersFor(filter: SourceFilter): CatalogProvider[] {
  if (filter === 'youtube') return allProviders.filter(provider => provider.source === 'youtube');
  if (filter === 'downloadable') return catalogProviders;
  return allProviders;
}

/** Round-robin interleave so no single catalogue dominates the result list. */
function interleave(groups: MusicTrack[][], limit: number): MusicTrack[] {
  const output: MusicTrack[] = [];
  const seen = new Set<string>();
  const cursors = groups.map(() => 0);
  let guard = 0;
  while (output.length < limit && guard < 1000) {
    let added = false;
    groups.forEach((group, groupIndex) => {
      while (cursors[groupIndex] < group.length && seen.has(group[cursors[groupIndex]].id)) {
        cursors[groupIndex] += 1;
      }
      if (cursors[groupIndex] < group.length && output.length < limit) {
        const track = group[cursors[groupIndex]];
        cursors[groupIndex] += 1;
        seen.add(track.id);
        output.push(track);
        added = true;
      }
    });
    guard += 1;
    if (!added) break;
  }
  return output;
}

export async function unifiedSearch(
  query: SearchQuery,
  options: {signal?: AbortSignal; timeoutMs?: number; providers?: CatalogProvider[]} = {},
): Promise<UnifiedSearchResult> {
  const text = query.text.trim();
  if (!text) {
    return {query: text, tracks: [], bySource: [], errors: [], total: 0};
  }
  const filter: SourceFilter = query.source ?? 'all';
  const providers = options.providers ?? providersFor(filter);
  const limit = Math.min(Math.max(query.limit ?? 40, 1), 100);

  const settled = await Promise.all(
    providers.map(async provider => {
      const started = Date.now();
      try {
        const tracks = await provider.search({
          query: text,
          genre: query.genre ?? 'all',
          limit: Math.min(20, limit),
          signal: options.signal,
        });
        return {
          source: provider.source,
          tracks,
          elapsedMs: Date.now() - started,
        } satisfies ProviderResult & {elapsedMs: number};
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        return {
          source: provider.source,
          tracks: [],
          error: message,
          unconfigured: message.includes('Add ') || message.includes('not set'),
        } satisfies ProviderResult;
      }
    }),
  );

  const bySource: ProviderResult[] = settled.map(({source, tracks, error, unconfigured}) => ({
    source,
    tracks,
    error,
    unconfigured,
  }));

  const errors = bySource
    .filter(result => result.error)
    .map(result => ({source: result.source, message: result.error as string}));

  const groups = bySource.map(result => result.tracks);
  const tracks = filter === 'all' ? interleave(groups, limit) : groups.flat().slice(0, limit);

  return {
    query: text,
    tracks,
    bySource,
    errors,
    total: tracks.length,
  };
}

export function filterTracksBySource(tracks: MusicTrack[], filter: SourceFilter): MusicTrack[] {
  if (filter === 'all') return tracks;
  if (filter === 'youtube') return tracks.filter(track => track.source === 'youtube');
  return tracks.filter(track => track.source !== 'youtube' && Boolean(track.download));
}

export function providerSummary(result: ProviderResult): string {
  if (result.unconfigured) return 'Not configured';
  if (result.error) return result.error;
  return `${result.tracks.length} result${result.tracks.length === 1 ? '' : 's'}`;
}

export const SOURCE_ORDER: MusicSource[] = [
  'youtube',
  'jamendo',
  'openverse',
  'internetarchive',
  'fma',
  'ccmixter',
];
