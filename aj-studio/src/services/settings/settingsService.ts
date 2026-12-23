import AsyncStorage from '@react-native-async-storage/async-storage';
import {env} from '../../config/env';

export interface AppSettings {
  /** Only download while on Wi-Fi (checked via NetInfo-free reachability heuristic). */
  wifiOnlyDownloads: boolean;
  maxConcurrentDownloads: number;
  /** Prefer the highest available artwork quality. */
  highQualityArtwork: boolean;
  /** Region used for YouTube search relevance. Empty = worldwide. */
  youtubeRegion: string;
  /** Keep YouTube audio playing when the app is backgrounded. Always false by policy. */
  youtubeBackgroundAudio: false;
  /** Crossfade length in seconds for the native player. */
  crossfadeSec: number;
  /** Record recently played tracks. */
  recordHistory: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  wifiOnlyDownloads: env.wifiOnlyDefault,
  maxConcurrentDownloads: env.maxConcurrentDownloads,
  highQualityArtwork: true,
  youtubeRegion: '',
  youtubeBackgroundAudio: false,
  crossfadeSec: 0,
  recordHistory: true,
};

const STORAGE_KEY = 'ajstudio.settings.v1';

type Listener = (settings: AppSettings) => void;

export class SettingsService {
  private settings: AppSettings = {...DEFAULT_SETTINGS};
  private readonly listeners = new Set<Listener>();
  private loadPromise: Promise<AppSettings> | null = null;

  async load(): Promise<AppSettings> {
    if (!this.loadPromise) {
      this.loadPromise = (async () => {
        try {
          const raw = await AsyncStorage.getItem(STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as Partial<AppSettings>;
            this.settings = {...DEFAULT_SETTINGS, ...parsed, youtubeBackgroundAudio: false};
          }
        } catch {
          this.settings = {...DEFAULT_SETTINGS};
        }
        this.emit();
        return this.settings;
      })();
    }
    return this.loadPromise;
  }

  get(): AppSettings {
    return this.settings;
  }

  async update(patch: Partial<AppSettings>): Promise<AppSettings> {
    this.settings = {...this.settings, ...patch, youtubeBackgroundAudio: false};
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Settings stay in memory if persistence fails.
    }
    this.emit();
    return this.settings;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.settings);
      } catch {
        // ignore subscriber errors
      }
    }
  }
}

export const settingsService = new SettingsService();
