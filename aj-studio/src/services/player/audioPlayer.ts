import {Platform} from 'react-native';
import {check, PERMISSIONS, request, RESULTS} from 'react-native-permissions';
import TrackPlayer, {
  AppKilledPlaybackBehavior,
  Capability,
  RepeatMode,
  State,
  type Track,
} from 'react-native-track-player';
import type {MusicTrack} from '../../types/music';

export interface LocalQueueItem {
  track: MusicTrack;
  /** Absolute path returned by the download engine. */
  path: string;
}

let configured = false;
let originalOrder: string[] = [];

const NOTIFICATION_CAPABILITIES = [
  Capability.Play,
  Capability.Pause,
  Capability.SkipToNext,
  Capability.SkipToPrevious,
  Capability.SeekTo,
];

export async function setupAudioPlayer(): Promise<void> {
  if (configured) return;
  await TrackPlayer.setupPlayer({autoHandleInterruptions: true});
  await TrackPlayer.updateOptions({
    capabilities: [
      Capability.Play,
      Capability.Pause,
      Capability.SkipToNext,
      Capability.SkipToPrevious,
      Capability.SeekTo,
      Capability.Stop,
    ],
    notificationCapabilities: NOTIFICATION_CAPABILITIES,
    compactCapabilities: [Capability.Play, Capability.Pause, Capability.SkipToNext],
    progressUpdateEventInterval: 1,
    android: {
      appKilledPlaybackBehavior: AppKilledPlaybackBehavior.PausePlayback,
      alwaysPauseOnInterruption: true,
    },
  });
  configured = true;
}

function toTrack(item: LocalQueueItem): Track {
  return {
    id: item.track.id,
    url: `file://${item.path}`,
    title: item.track.title,
    artist: item.track.artist,
    album: item.track.album,
    duration: item.track.durationSec,
    artwork: item.track.artwork ? undefined : require('../../assets/aj-cover.png'),
  } as Track;
}

/** Android 13+ requires POST_NOTIFICATIONS for the media notification. */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return true;
  try {
    const current = await check(PERMISSIONS.ANDROID.POST_NOTIFICATIONS);
    if (current === RESULTS.GRANTED) return true;
    const result = await request(PERMISSIONS.ANDROID.POST_NOTIFICATIONS);
    return result === RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export async function playLocalQueue(items: LocalQueueItem[], startIndex = 0): Promise<void> {
  if (items.length === 0) return;
  await setupAudioPlayer();
  await ensureNotificationPermission();
  await TrackPlayer.reset();
  await TrackPlayer.add(items.map(toTrack));
  originalOrder = items.map(item => item.track.id);
  await TrackPlayer.skip(Math.max(0, Math.min(startIndex, items.length - 1)));
  await TrackPlayer.play();
}

export async function playSingle(item: LocalQueueItem): Promise<void> {
  await playLocalQueue([item], 0);
}

export async function togglePlayPause(): Promise<void> {
  const state = await TrackPlayer.getState();
  if (state === State.Playing || state === State.Buffering) {
    await TrackPlayer.pause();
  } else {
    await TrackPlayer.play();
  }
}

export async function next(): Promise<void> {
  await TrackPlayer.skipToNext();
}

export async function previous(): Promise<void> {
  await TrackPlayer.skipToPrevious();
}

export async function skipToIndex(index: number): Promise<void> {
  await TrackPlayer.skip(Math.max(0, index));
}

export async function seekTo(seconds: number): Promise<void> {
  await TrackPlayer.seekTo(Math.max(0, seconds));
}

export async function setRepeatMode(mode: 'off' | 'track' | 'queue'): Promise<void> {
  await TrackPlayer.setRepeatMode(
    mode === 'track' ? RepeatMode.Track : mode === 'queue' ? RepeatMode.Queue : RepeatMode.Off,
  );
}

export async function getRepeatMode(): Promise<'off' | 'track' | 'queue'> {
  const mode = await TrackPlayer.getRepeatMode();
  if (mode === RepeatMode.Track) return 'track';
  if (mode === RepeatMode.Queue) return 'queue';
  return 'off';
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Track Player v4 has no native shuffle flag, so shuffling reorders the queue
 * and keeps the original order so it can be restored.
 */
export async function toggleShuffle(enabled: boolean): Promise<void> {
  const queue = await TrackPlayer.getQueue();
  if (queue.length === 0) return;
  const currentIndex = (await TrackPlayer.getCurrentTrack()) ?? 0;
  const current = queue[currentIndex];
  const ids = queue.map(track => String(track.id));
  const baseOrder = originalOrder.length === ids.length ? originalOrder : ids;
  const position = baseOrder.indexOf(String(current.id));
  const ordered = position >= 0 ? baseOrder : ids;
  const rest = ordered.filter(id => id !== String(current.id));
  const nextOrder = enabled ? shuffleArray(rest) : rest;

  const byId = new Map(queue.map(track => [String(track.id), track]));
  const rebuilt = [current, ...nextOrder.map(id => byId.get(id)).filter(Boolean)] as Track[];
  await TrackPlayer.reset();
  await TrackPlayer.add(rebuilt);
  await TrackPlayer.skip(0);
  await TrackPlayer.play();
}

export async function getQueue(): Promise<Track[]> {
  return TrackPlayer.getQueue();
}

export async function getCurrentTrackIndex(): Promise<number | undefined> {
  return (await TrackPlayer.getCurrentTrack()) ?? undefined;
}

export async function getPosition(): Promise<number> {
  return TrackPlayer.getPosition();
}

export async function getDuration(): Promise<number> {
  return TrackPlayer.getDuration();
}

export async function getPlayerState(): Promise<State> {
  return TrackPlayer.getState();
}

export async function stopPlayback(): Promise<void> {
  await TrackPlayer.stop();
}

export function isConfigured(): boolean {
  return configured;
}
