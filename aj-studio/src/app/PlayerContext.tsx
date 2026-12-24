import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {AppState} from 'react-native';
import TrackPlayer, {Event, State} from 'react-native-track-player';
import type {MusicTrack} from '../types/music';
import {
  next as playerNext,
  playLocalQueue,
  previous as playerPrevious,
  seekTo,
  setRepeatMode,
  setupAudioPlayer,
  skipToIndex,
  togglePlayPause,
  toggleShuffle as playerShuffle,
  type LocalQueueItem,
} from '../services/player/audioPlayer';

export type RepeatSetting = 'off' | 'track' | 'queue';

export interface LocalPlayback {
  track: MusicTrack;
  path: string;
  isPlaying: boolean;
  position: number;
  duration: number;
}

export interface PlayerContextValue {
  local: LocalPlayback | null;
  youtube: MusicTrack | null;
  youtubePlaying: boolean;
  repeat: RepeatSetting;
  shuffle: boolean;
  queue: LocalQueueItem[];
  currentIndex: number;
  skipTo: (index: number) => Promise<void>;
  playLocal: (items: LocalQueueItem[], index?: number) => Promise<void>;
  playYouTube: (track: MusicTrack) => void;
  stopYouTube: () => void;
  setYouTubePlaying: (playing: boolean) => void;
  toggle: () => Promise<void>;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  seek: (seconds: number) => Promise<void>;
  cycleRepeat: () => Promise<void>;
  toggleShuffle: () => Promise<void>;
  clearLocal: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({children}: {children: ReactNode}) {
  const [local, setLocal] = useState<LocalPlayback | null>(null);
  const [youtube, setYoutube] = useState<MusicTrack | null>(null);
  const [youtubePlaying, setYouTubePlaying] = useState(false);
  const [repeat, setRepeat] = useState<RepeatSetting>('off');
  const [shuffle, setShuffle] = useState(false);
  const [queue, setQueue] = useState<LocalQueueItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const localRef = useRef<LocalPlayback | null>(null);
  const queueTracksRef = useRef<Map<string, MusicTrack>>(new Map());

  const syncLocal = useCallback((patch: Partial<LocalPlayback> | null) => {
    setLocal(previous => {
      if (!previous && !patch) return null;
      const nextValue = patch ? {...(previous as LocalPlayback), ...patch} : null;
      localRef.current = nextValue;
      return nextValue;
    });
  }, []);

  useEffect(() => {
    // Track Player must be initialised in the foreground before events are bound.
    void setupAudioPlayer().catch(() => undefined);
  }, []);

  useEffect(() => {
    const subscriptions = [
      TrackPlayer.addEventListener(Event.PlaybackState, event => {
        const playing = event.state === State.Playing || event.state === State.Buffering;
        syncLocal({isPlaying: playing});
      }),
      TrackPlayer.addEventListener(Event.PlaybackProgressUpdated, event => {
        syncLocal({position: event.position, duration: event.duration});
      }),
      TrackPlayer.addEventListener(Event.PlaybackActiveTrackChanged, event => {
        if (!event.track) return;
        const known = queueTracksRef.current.get(String(event.track.id));
        setCurrentIndex(typeof event.index === 'number' ? event.index : 0);
        if (known) {
          syncLocal({
            track: known,
            duration: known.durationSec ?? event.track.duration ?? localRef.current?.duration ?? 0,
          });
        }
      }),
    ];
    return () => subscriptions.forEach(subscription => subscription.remove());
  }, [syncLocal]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState !== 'active') {
        // YouTube audio must stop when the app leaves the foreground.
        setYouTubePlaying(false);
      }
    });
    return () => subscription.remove();
  }, []);

  const playLocal = useCallback(
    async (items: LocalQueueItem[], index = 0) => {
      if (items.length === 0) return;
      setYoutube(null);
      setYouTubePlaying(false);
      const item = items[Math.max(0, Math.min(index, items.length - 1))];
      queueTracksRef.current = new Map(items.map(entry => [entry.track.id, entry.track]));
      setQueue(items);
      setCurrentIndex(Math.max(0, Math.min(index, items.length - 1)));
      syncLocal({
        track: item.track,
        path: item.path,
        isPlaying: true,
        position: 0,
        duration: item.track.durationSec ?? 0,
      });
      await playLocalQueue(items, index);
    },
    [syncLocal],
  );

  const playYouTube = useCallback((track: MusicTrack) => {
    void TrackPlayer.pause().catch(() => undefined);
    setLocal(null);
    setYoutube(track);
    setYouTubePlaying(true);
  }, []);

  const stopYouTube = useCallback(() => {
    setYoutube(null);
    setYouTubePlaying(false);
  }, []);

  const toggle = useCallback(async () => {
    if (youtube) {
      setYouTubePlaying(previous => !previous);
      return;
    }
    if (!localRef.current) return;
    await togglePlayPause();
  }, [youtube]);

  const next = useCallback(async () => {
    if (youtube) return;
    await playerNext();
  }, [youtube]);

  const previous = useCallback(async () => {
    if (youtube) return;
    await playerPrevious();
  }, [youtube]);

  const seek = useCallback(
    async (seconds: number) => {
      if (youtube) return;
      await seekTo(seconds);
    },
    [youtube],
  );

  const cycleRepeat = useCallback(async () => {
    const currentIndex = repeat === 'off' ? 0 : repeat === 'queue' ? 1 : 2;
    const nextValue = (['off', 'queue', 'track'] as RepeatSetting[])[(currentIndex + 1) % 3];
    setRepeat(nextValue);
    await setRepeatMode(nextValue);
  }, [repeat]);

  const toggleShuffle = useCallback(async () => {
    const enabled = !shuffle;
    setShuffle(enabled);
    await playerShuffle(enabled);
  }, [shuffle]);

  const skipTo = useCallback(async (index: number) => {
    await skipToIndex(index);
  }, []);

  const clearLocal = useCallback(() => {
    syncLocal(null);
  }, [syncLocal]);

  const value = useMemo<PlayerContextValue>(
    () => ({
      local,
      youtube,
      youtubePlaying,
      repeat,
      shuffle,
      queue,
      currentIndex,
      skipTo,
      playLocal,
      playYouTube,
      stopYouTube,
      setYouTubePlaying,
      toggle,
      next,
      previous,
      seek,
      cycleRepeat,
      toggleShuffle,
      clearLocal,
    }),
    [
      local,
      youtube,
      youtubePlaying,
      repeat,
      shuffle,
      queue,
      currentIndex,
      skipTo,
      playLocal,
      playYouTube,
      stopYouTube,
      toggle,
      next,
      previous,
      seek,
      cycleRepeat,
      toggleShuffle,
      clearLocal,
    ],
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerContextValue {
  const context = useContext(PlayerContext);
  if (!context) throw new Error('usePlayer must be used inside PlayerProvider');
  return context;
}
