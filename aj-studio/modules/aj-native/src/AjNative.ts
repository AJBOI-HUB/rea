import { NativeModule, requireNativeModule } from "expo";

export type NativeDownloadEvent = {
  id: string;
  status:
    | "queued"
    | "running"
    | "paused"
    | "completed"
    | "failed"
    | "cancelled";
  bytes?: number | null;
  total?: number | null;
  durationMs?: number;
  artworkFile?: string | null;
  errorCode?: string;
  errorMessage?: string;
};

export type RepeatMode = "off" | "all" | "one";

export type NativePlayerState = {
  index: number;
  trackId: string | null;
  isPlaying: boolean;
  playWhenReady: boolean;
  playback: "idle" | "buffering" | "ready" | "ended";
  positionMs: number;
  durationMs: number;
  repeat: RepeatMode;
  shuffle: boolean;
  /** Present only when the queue itself changed. */
  queue?: string[];
};

export type NativePlayerEvent =
  | NativePlayerState
  | {
      errorCode:
        | "network"
        | "unavailable"
        | "missing_file"
        | "unsupported"
        | "unknown";
    };

export type NativeQueueItem = {
  id: string;
  uri: string;
  title: string;
  artist: string;
  album: string | null;
  artworkUri: string | null;
};

export type NativeDownloadRequest = {
  id: string;
  url: string;
  fileName: string;
  title: string;
  md5: string | null;
  artworkUrl: string | null;
};

/** Either what was saved, or the reason nothing was. */
export type NativeImportResult = {
  errorCode?: "unreadable" | "unsupported" | "no_space";
  fileName?: string;
  md5?: string;
  bytes?: number;
  durationMs?: number;
  title?: string | null;
  artist?: string | null;
  album?: string | null;
  genre?: string | null;
  year?: string | null;
  artworkFile?: string | null;
};

type Events = {
  onDownload: (event: NativeDownloadEvent) => void;
  onPlayer: (event: NativePlayerEvent) => void;
};

declare class AjNativeModule extends NativeModule<Events> {
  enqueueDownload(request: NativeDownloadRequest): Promise<boolean>;
  pauseDownload(id: string): Promise<boolean>;
  cancelDownload(id: string, fileName: string): Promise<boolean>;
  activeDownloads(): Promise<string[]>;

  fileUri(name: string): string;
  listFiles(): Promise<Record<string, number>>;
  probeFile(name: string): Promise<number | null>;
  deleteFiles(names: string[]): Promise<void>;
  /** Copies a picked song into the app and reads its tags. */
  importFile(uri: string, displayName: string): Promise<NativeImportResult>;
  storageInfo(): Promise<{ freeBytes: number; totalBytes: number }>;

  getPlayer(): Promise<NativePlayerState>;
  setQueue(
    items: NativeQueueItem[],
    index: number,
    positionMs: number,
    play: boolean,
  ): Promise<void>;
  insertInQueue(items: NativeQueueItem[], next: boolean): Promise<void>;
  removeFromQueue(index: number): Promise<void>;
  jumpTo(index: number): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
  seekTo(positionMs: number): Promise<void>;
  setRepeat(mode: RepeatMode): Promise<void>;
  setShuffle(enabled: boolean): Promise<void>;
}

export default requireNativeModule<AjNativeModule>("AjNative");
