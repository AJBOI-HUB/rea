import {env} from '../../config/env';
import type {GenreId, MusicTrack} from '../../types/music';
import {requestJson, ProviderError} from '../http';
import {buildGenreQuery, matchesGenre} from '../search/genre';
import {buildThumbnailUrl, isYouTubeVideoId} from './youtubePlayback';
import {parseIsoDuration} from '../../utils/format';

export interface YouTubeThumbnails {
  default?: {url?: string};
  medium?: {url?: string};
  high?: {url?: string};
  standard?: {url?: string};
  maxres?: {url?: string};
}

export interface YouTubeSearchItem {
  id?: {kind?: string; videoId?: string; channelId?: string; playlistId?: string};
  snippet?: {
    publishedAt?: string;
    channelId?: string;
    channelTitle?: string;
    title?: string;
    description?: string;
    thumbnails?: YouTubeThumbnails;
    liveBroadcastContent?: string;
  };
}

export interface YouTubeSearchResponse {
  items?: YouTubeSearchItem[];
  nextPageToken?: string;
  prevPageToken?: string;
  pageInfo?: {totalResults?: number; resultsPerPage?: number};
  regionCode?: string;
}

export interface YouTubeVideoItem {
  id?: string;
  contentDetails?: {duration?: string; definition?: string; licensedContent?: boolean};
  status?: {uploadStatus?: string; embeddable?: boolean; privacyStatus?: string};
  snippet?: {
    publishedAt?: string;
    channelId?: string;
    channelTitle?: string;
    title?: string;
    description?: string;
    thumbnails?: YouTubeThumbnails;
  };
  statistics?: {viewCount?: string; likeCount?: string};
}

export interface YouTubeVideosResponse {
  items?: YouTubeVideoItem[];
}

export interface YouTubeVideoDetails {
  id: string;
  title?: string;
  channelId?: string;
  channelTitle?: string;
  durationSec?: number;
  embeddable: boolean;
  privacyStatus?: string;
  publishedAt?: string;
  thumbnails?: YouTubeThumbnails;
  viewCount?: number;
}

export interface YouTubeChannel {
  id: string;
  title?: string;
  description?: string;
  thumbnail?: string;
  subscriberCount?: number;
  videoCount?: number;
}

interface YouTubeChannelsResponse {
  items?: {
    id?: string;
    snippet?: {title?: string; description?: string; thumbnails?: YouTubeThumbnails};
    statistics?: {subscriberCount?: string; videoCount?: string; hiddenSubscriberCount?: boolean};
  }[];
}

export type YouTubeOrder = 'relevance' | 'date' | 'rating' | 'viewCount' | 'title' | 'videoCount';

export interface YouTubeSearchOptions {
  query: string;
  genre?: GenreId | 'all';
  limit?: number;
  pageToken?: string;
  order?: YouTubeOrder;
  type?: 'video' | 'channel' | 'playlist';
  videoDuration?: 'short' | 'medium' | 'long' | 'any';
  videoDefinition?: 'high' | 'standard' | 'any';
  regionCode?: string;
  relevanceLanguage?: string;
  publishedAfter?: string;
  signal?: AbortSignal;
}

export interface YouTubeSearchResult {
  tracks: MusicTrack[];
  nextPageToken?: string;
  totalResults?: number;
  regionCode?: string;
}

function thumbnailOf(thumbnails?: YouTubeThumbnails): string | undefined {
  return (
    thumbnails?.maxres?.url ??
    thumbnails?.standard?.url ??
    thumbnails?.high?.url ??
    thumbnails?.medium?.url ??
    thumbnails?.default?.url
  );
}

export function parseVideoDetails(payload: unknown): Map<string, YouTubeVideoDetails> {
  const data = payload as YouTubeVideosResponse;
  const map = new Map<string, YouTubeVideoDetails>();
  for (const item of data?.items ?? []) {
    if (!item.id) continue;
    map.set(item.id, {
      id: item.id,
      title: item.snippet?.title,
      channelId: item.snippet?.channelId,
      channelTitle: item.snippet?.channelTitle,
      durationSec: parseIsoDuration(item.contentDetails?.duration),
      embeddable: item.status?.embeddable !== false,
      privacyStatus: item.status?.privacyStatus,
      publishedAt: item.snippet?.publishedAt,
      thumbnails: item.snippet?.thumbnails,
      viewCount: item.statistics?.viewCount ? Number(item.statistics.viewCount) : undefined,
    });
  }
  return map;
}

export function parseYouTubeSearch(
  payload: unknown,
  details?: Map<string, YouTubeVideoDetails>,
): MusicTrack[] {
  const data = payload as YouTubeSearchResponse;
  const items = data?.items ?? [];
  const tracks: MusicTrack[] = [];

  for (const item of items) {
    const videoId = item.id?.videoId;
    if (!videoId || !isYouTubeVideoId(videoId)) continue;
    const snippet = item.snippet ?? {};
    const detail = details?.get(videoId);
    const track: MusicTrack = {
      id: `youtube:${videoId}`,
      source: 'youtube',
      sourceId: videoId,
      title: snippet.title?.trim() || 'Untitled video',
      artist: snippet.channelTitle?.trim() || 'YouTube',
      album: undefined,
      durationSec: detail?.durationSec,
      artwork: thumbnailOf(snippet.thumbnails) ?? buildThumbnailUrl(videoId),
      sourceUrl: `https://www.youtube.com/watch?v=${videoId}`,
      kind: 'streaming',
      channelTitle: snippet.channelTitle,
      channelId: snippet.channelId,
      publishedAt: snippet.publishedAt,
      embeddable: detail ? detail.embeddable : true,
      note: detail && !detail.embeddable ? 'Embedding disabled by the uploader' : undefined,
    };
    tracks.push(track);
  }
  return tracks;
}

export function parseYouTubeChannels(payload: unknown): YouTubeChannel[] {
  const data = payload as YouTubeChannelsResponse;
  return (data?.items ?? [])
    .filter(item => item.id)
    .map(item => ({
      id: item.id as string,
      title: item.snippet?.title,
      description: item.snippet?.description,
      thumbnail: thumbnailOf(item.snippet?.thumbnails),
      subscriberCount: item.statistics?.subscriberCount
        ? Number(item.statistics.subscriberCount)
        : undefined,
      videoCount: item.statistics?.videoCount ? Number(item.statistics.videoCount) : undefined,
    }));
}

export class YouTubeClient {
  constructor(
    private readonly apiKey: string = env.youtubeApiKey,
    private readonly baseUrl: string = env.youtubeApiBase,
  ) {}

  isConfigured(): boolean {
    return this.apiKey.length > 0 || env.proxyUrl.length > 0;
  }

  private async get<T>(
    path: string,
    params: Record<string, string | undefined>,
    signal?: AbortSignal,
  ): Promise<T> {
    if (!this.isConfigured()) {
      throw new ProviderError(
        'youtube',
        'Add YOUTUBE_API_KEY to .env (or set AJ_PROXY_URL) to search YouTube',
        false,
      );
    }
    const clean = Object.fromEntries(
      Object.entries(params).filter(([, value]) => value !== undefined && value !== ''),
    ) as Record<string, string>;
    const url = env.proxyUrl
      ? `${env.proxyUrl.replace(/\/$/, '')}/youtube/${path}`
      : `${this.baseUrl.replace(/\/$/, '')}/${path}`;
    return requestJson<T>('youtube', {method: 'GET', url, params: clean, signal});
  }

  async search(options: YouTubeSearchOptions): Promise<YouTubeSearchResult> {
    const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);
    const response = await this.get<YouTubeSearchResponse>(
      'search',
      {
        part: 'snippet',
        q: buildGenreQuery(options.query, options.genre),
        type: options.type ?? 'video',
        maxResults: String(limit),
        pageToken: options.pageToken,
        order: options.order ?? 'relevance',
        videoDuration: options.videoDuration,
        videoDefinition: options.videoDefinition,
        regionCode: options.regionCode,
        relevanceLanguage: options.relevanceLanguage,
        publishedAfter: options.publishedAfter,
        safeSearch: 'moderate',
      },
      options.signal,
    );

    const tracks = parseYouTubeSearch(response);
    const ids = tracks.map(track => track.sourceId);
    if (ids.length > 0) {
      try {
        const details = await this.getVideoDetails(ids, options.signal);
        for (const track of tracks) {
          const detail = details.get(track.sourceId);
          if (!detail) continue;
          track.durationSec = detail.durationSec;
          track.embeddable = detail.embeddable;
          track.note = detail.embeddable ? undefined : 'Embedding disabled by the uploader';
        }
      } catch {
        // Duration/embeddability is enrichment — the search results still stand.
      }
    }

    return {
      tracks: tracks.filter(track => matchesGenre(track, options.genre)),
      nextPageToken: response.nextPageToken,
      totalResults: response.pageInfo?.totalResults,
      regionCode: response.regionCode,
    };
  }

  async getVideoDetails(ids: string[], signal?: AbortSignal): Promise<Map<string, YouTubeVideoDetails>> {
    if (ids.length === 0) return new Map();
    const response = await this.get<YouTubeVideosResponse>(
      'videos',
      {part: 'contentDetails,status,snippet,statistics', id: ids.slice(0, 50).join(',')},
      signal,
    );
    return parseVideoDetails(response);
  }

  async getChannel(channelId: string, signal?: AbortSignal): Promise<YouTubeChannel | undefined> {
    const response = await this.get<YouTubeChannelsResponse>(
      'channels',
      {part: 'snippet,statistics', id: channelId},
      signal,
    );
    return parseYouTubeChannels(response)[0];
  }
}

export const youtubeClient = new YouTubeClient();
