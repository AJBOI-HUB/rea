import {
  filterTracksBySource,
  providersFor,
  unifiedSearch,
} from '../src/services/search/unifiedSearch';
import type {CatalogProvider} from '../src/services/catalogs/types';
import type {MusicSource, MusicTrack} from '../src/types/music';

const makeTrack = (source: MusicSource, id: string): MusicTrack => ({
  id: `${source}:${id}`,
  source,
  sourceId: id,
  title: `${source} ${id}`,
  artist: 'Artist',
  sourceUrl: 'https://example.com',
  kind: source === 'youtube' ? 'streaming' : 'downloadable',
  download:
    source === 'youtube'
      ? undefined
      : {
          url: `https://cdn/${source}/${id}.mp3`,
          format: 'mp3',
          licenseName: 'CC BY 4.0',
          attribution: 'x',
          allowsDownload: true,
        },
});

class FakeProvider implements CatalogProvider {
  readonly requiresKey = false;
  readonly label = 'Fake';

  constructor(
    readonly source: MusicSource,
    private readonly tracks: MusicTrack[],
    private readonly error?: string,
    private readonly unconfigured = false,
  ) {}

  isConfigured(): boolean {
    return !this.unconfigured;
  }

  async search(): Promise<MusicTrack[]> {
    if (this.error) throw new Error(this.error);
    return this.tracks;
  }
}

describe('unifiedSearch', () => {
  it('interleaves sources so one catalogue cannot dominate', async () => {
    const youtube = new FakeProvider('youtube', [
      makeTrack('youtube', '1'),
      makeTrack('youtube', '2'),
      makeTrack('youtube', '3'),
    ]);
    const jamendo = new FakeProvider('jamendo', [
      makeTrack('jamendo', '1'),
      makeTrack('jamendo', '2'),
    ]);

    const result = await unifiedSearch(
      {text: 'afrobeats', source: 'all', limit: 10},
      {providers: [youtube, jamendo]},
    );

    expect(result.tracks.map(track => track.id)).toEqual([
      'youtube:1',
      'jamendo:1',
      'youtube:2',
      'jamendo:2',
      'youtube:3',
    ]);
  });

  it('keeps results from healthy providers when one fails', async () => {
    const broken = new FakeProvider('fma', [], 'Add FMA_API_KEY to .env to search the Free Music Archive', true);
    const healthy = new FakeProvider('openverse', [makeTrack('openverse', '1')]);
    const result = await unifiedSearch(
      {text: 'gospel', source: 'all', limit: 10},
      {providers: [broken, healthy]},
    );
    expect(result.tracks).toHaveLength(1);
    expect(result.errors[0].source).toBe('fma');
    expect(result.errors[0].message).toContain('FMA_API_KEY');
    expect(result.bySource.find(item => item.source === 'fma')?.unconfigured).toBe(true);
  });

  it('respects the result limit', async () => {
    const provider = new FakeProvider(
      'openverse',
      Array.from({length: 20}, (_, index) => makeTrack('openverse', String(index))),
    );
    const result = await unifiedSearch({text: 'pop', limit: 5}, {providers: [provider]});
    expect(result.tracks).toHaveLength(5);
    expect(result.total).toBe(5);
  });

  it('returns an empty result for a blank query', async () => {
    const provider = new FakeProvider('openverse', [makeTrack('openverse', '1')]);
    const result = await unifiedSearch({text: '   ', limit: 5}, {providers: [provider]});
    expect(result.tracks).toHaveLength(0);
  });

  it('selects the right providers for each source filter', () => {
    expect(providersFor('youtube').map(provider => provider.source)).toEqual(['youtube']);
    const downloadable = providersFor('downloadable').map(provider => provider.source);
    expect(downloadable).not.toContain('youtube');
    expect(downloadable).toContain('jamendo');
    expect(providersFor('all')).toHaveLength(6);
  });

  it('filters tracks by source', () => {
    const tracks = [
      makeTrack('youtube', '1'),
      makeTrack('jamendo', '1'),
      {...makeTrack('openverse', '1'), download: undefined},
    ];
    expect(filterTracksBySource(tracks, 'youtube')).toHaveLength(1);
    expect(filterTracksBySource(tracks, 'downloadable')).toHaveLength(1);
    expect(filterTracksBySource(tracks, 'all')).toHaveLength(3);
  });
});
