import {
  assertNotYouTubeDownload,
  buildEmbedUrl,
  buildThumbnailUrl,
  buildWatchUrl,
  checkPlayback,
  isYouTubeVideoId,
} from '../src/services/youtube/youtubePlayback';
import type {MusicTrack} from '../src/types/music';

const youtubeTrack = (overrides: Partial<MusicTrack> = {}): MusicTrack => ({
  id: 'youtube:dQw4w9WgXcQ',
  source: 'youtube',
  sourceId: 'dQw4w9WgXcQ',
  title: 'Never Gonna Give You Up',
  artist: 'Rick Astley',
  sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  kind: 'streaming',
  embeddable: true,
  ...overrides,
});

describe('youtubePlayback', () => {
  it('validates YouTube ids', () => {
    expect(isYouTubeVideoId('dQw4w9WgXcQ')).toBe(true);
    expect(isYouTubeVideoId('short')).toBe(false);
    expect(isYouTubeVideoId('dQw4w9WgXcQ!!')).toBe(false);
    expect(isYouTubeVideoId(undefined)).toBe(false);
  });

  it('builds the official embed URL with controls and API enabled', () => {
    const url = buildEmbedUrl('dQw4w9WgXcQ');
    expect(url).toContain('https://www.youtube.com/embed/dQw4w9WgXcQ');
    expect(url).toContain('enablejsapi=1');
    expect(url).toContain('controls=1');
    expect(url).toContain('rel=0');
    expect(url).not.toContain('autoplay=1');
  });

  it('supports start offset and autoplay when requested', () => {
    const url = buildEmbedUrl('dQw4w9WgXcQ', {start: 42, autoplay: true});
    expect(url).toContain('start=42');
    expect(url).toContain('autoplay=1');
  });

  it('rejects invalid ids instead of building a broken player', () => {
    expect(() => buildEmbedUrl('not-a-real-id')).toThrow();
    expect(() => buildWatchUrl('x')).toThrow();
  });

  it('builds watch and thumbnail URLs', () => {
    expect(buildWatchUrl('dQw4w9WgXcQ')).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(buildThumbnailUrl('dQw4w9WgXcQ', 'high')).toBe(
      'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    );
  });

  it('blocks playback when the uploader disabled embedding', () => {
    const result = checkPlayback(youtubeTrack({embeddable: false}));
    expect(result.playable).toBe(false);
    expect(result.reason).toContain('embedding');
  });

  it('blocks playback for invalid ids', () => {
    const result = checkPlayback(youtubeTrack({sourceId: 'bad'}));
    expect(result.playable).toBe(false);
  });

  it('allows embeddable YouTube playback', () => {
    const result = checkPlayback(youtubeTrack());
    expect(result.playable).toBe(true);
    expect(result.embedded).toBe(true);
  });

  it('requires a local file for downloadable tracks', () => {
    const downloadable: MusicTrack = {
      ...youtubeTrack(),
      id: 'jamendo:1',
      source: 'jamendo',
      sourceId: '1',
      kind: 'downloadable',
      download: {
        url: 'https://cdn/1.mp3',
        format: 'mp3',
        licenseName: 'CC BY',
        attribution: 'x',
        allowsDownload: true,
      },
    };
    expect(checkPlayback(downloadable).playable).toBe(false);
    expect(checkPlayback(downloadable, {fileExists: true}).playable).toBe(true);
  });

  it('guards the download engine against YouTube tracks', () => {
    expect(() => assertNotYouTubeDownload(youtubeTrack())).toThrow('never be downloaded');
  });
});
