import type {MusicTrack} from '../../types/music';

/**
 * YouTube playback policy.
 *
 * Playback is always delegated to YouTube's official IFrame Player (loaded from
 * https://www.youtube.com). AJ STUDIO never downloads, extracts or re-hosts
 * YouTube media, never hides the player chrome, and never keeps audio playing
 * in the background. Download offers are structurally impossible for YouTube
 * tracks: `MusicTrack.download` is only produced by legal catalogue providers.
 */

export const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export const YOUTUBE_POLICY = {
  player: 'Official YouTube IFrame Player API',
  downloads: 'Never — YouTube audio/video is not downloadable in AJ STUDIO',
  background: 'Disabled — playback pauses when the app leaves the foreground',
  ads: 'Preserved — advertisements and playback restrictions are respected',
  attribution: 'Video title, channel and a link back to YouTube are shown',
} as const;

export function isYouTubeVideoId(value?: string | null): boolean {
  return Boolean(value && YOUTUBE_ID_PATTERN.test(value));
}

export interface EmbedOptions {
  /** Start position in seconds. */
  start?: number;
  /** 0 hides controls, 1 shows them. We always show them. */
  controls?: 0 | 1;
  autoplay?: boolean;
}

export function buildEmbedUrl(videoId: string, options: EmbedOptions = {}): string {
  if (!isYouTubeVideoId(videoId)) {
    throw new Error(`Invalid YouTube video id: ${videoId}`);
  }
  const params = new URLSearchParams({
    enablejsapi: '1',
    playsinline: '1',
    rel: '0',
    modestbranding: '1',
    controls: String(options.controls ?? 1),
  });
  if (options.start && options.start > 0) params.set('start', String(Math.floor(options.start)));
  if (options.autoplay) params.set('autoplay', '1');
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
}

export function buildWatchUrl(videoId: string): string {
  if (!isYouTubeVideoId(videoId)) {
    throw new Error(`Invalid YouTube video id: ${videoId}`);
  }
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function buildThumbnailUrl(
  videoId: string,
  quality: 'default' | 'medium' | 'high' | 'standard' | 'maxres' = 'high',
): string {
  return `https://i.ytimg.com/vi/${videoId}/${quality
    .replace('default', 'default')
    .replace('medium', 'mqdefault')
    .replace('high', 'hqdefault')
    .replace('standard', 'sddefault')
    .replace('maxres', 'maxresdefault')}.jpg`;
}

export interface PlaybackCheck {
  playable: boolean;
  reason?: string;
  /** True when the player is YouTube's official embed. */
  embedded: boolean;
}

/**
 * Decides whether a track can be played inside the app.
 * YouTube tracks must be embeddable; downloaded tracks must exist on disk.
 */
export function checkPlayback(
  track: MusicTrack,
  context: {fileExists?: boolean} = {},
): PlaybackCheck {
  if (track.source === 'youtube') {
    if (!isYouTubeVideoId(track.sourceId)) {
      return {playable: false, reason: 'This YouTube result has no playable video id', embedded: true};
    }
    if (track.embeddable === false) {
      return {
        playable: false,
        reason: 'The uploader disabled embedding — open it on YouTube instead',
        embedded: true,
      };
    }
    return {playable: true, embedded: true};
  }
  if (track.kind === 'downloadable' || track.download) {
    return context.fileExists
      ? {playable: true, embedded: false}
      : {playable: false, reason: 'Download this track to listen offline', embedded: false};
  }
  return {playable: false, reason: 'No playable source for this track', embedded: false};
}

/** Guards the download engine against ever receiving a YouTube track. */
export function assertNotYouTubeDownload(track: MusicTrack): void {
  if (track.source === 'youtube' || track.download) {
    if (track.source === 'youtube') {
      throw new Error('YouTube media can never be downloaded');
    }
  }
}
