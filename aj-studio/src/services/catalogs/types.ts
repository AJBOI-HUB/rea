import type {GenreId, MusicSource, MusicTrack} from '../../types/music';

export interface CatalogSearchOptions {
  query: string;
  genre?: GenreId | 'all';
  limit?: number;
  signal?: AbortSignal;
}

export interface CatalogProvider {
  readonly source: MusicSource;
  readonly label: string;
  /** True when the provider needs an API key before it can search. */
  readonly requiresKey: boolean;
  /** True when the provider is configured and can be queried. */
  isConfigured(): boolean;
  /** Throws ProviderError with a human readable message on failure. */
  search(options: CatalogSearchOptions): Promise<MusicTrack[]>;
}
