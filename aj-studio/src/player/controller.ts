import type {
  NativePlayerEvent,
  NativePlayerState,
  NativeQueueItem,
  RepeatMode,
} from "../../modules/aj-native";
import type { Repository } from "../db/repository";
import type { Track } from "../domain/types";

export type PlayerNative = {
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
};

export type PlayerState = {
  queue: Track[];
  index: number;
  isPlaying: boolean;
  /** Playing was requested, even if audio hasn't started yet. */
  wantsToPlay: boolean;
  buffering: boolean;
  positionMs: number;
  /** When positionMs was measured, so the screen can count on from it. */
  measuredAt: number;
  durationMs: number;
  repeat: RepeatMode;
  shuffle: boolean;
};

export const IDLE_PLAYER: PlayerState = {
  queue: [],
  index: 0,
  isPlaying: false,
  wantsToPlay: false,
  buffering: false,
  positionMs: 0,
  measuredAt: 0,
  durationMs: 0,
  repeat: "off",
  shuffle: false,
};

type LocalFiles = (trackId: string) => {
  audioUri: string;
  artworkUri: string | null;
} | null;

type Session = { ids: string[]; index: number; positionMs: number };

const SESSION_KEY = "player.session";

const ERRORS: Record<string, string> = {
  network:
    "This track isn't downloaded and the connection dropped. Play a downloaded track or go online.",
  unavailable: "The source isn't serving this track right now.",
  missing_file: "The file is no longer on this phone. Download it again.",
  unsupported: "This phone can't play this audio file.",
  unknown: "This track couldn't be played.",
};

export class PlayerController {
  private state = IDLE_PLAYER;
  private queuedUris = new Map<string, string>();
  private lastRecorded: string | null = null;

  constructor(
    private readonly native: PlayerNative,
    private readonly repository: Repository,
    private readonly localFiles: LocalFiles,
    private readonly onChange: (state: PlayerState) => void,
    private readonly onError: (message: string) => void,
    private readonly onPlayed: () => void,
    private readonly now: () => number = Date.now,
  ) {}

  /** Picks up a running player, or reloads the last queue without playing it. */
  async restore(): Promise<void> {
    const current = await this.native.getPlayer();
    if (current.queue && current.queue.length > 0) {
      this.lastRecorded = current.trackId;
      this.handle(current);
      return;
    }
    const saved = this.repository.setting(SESSION_KEY);
    if (!saved) return;
    const session = JSON.parse(saved) as Session;
    const known = this.repository.tracksById(session.ids);
    const tracks = session.ids
      .map((id) => known.get(id))
      .filter((track) => track !== undefined);
    if (tracks.length === 0) return;
    const wanted = session.ids[session.index];
    const index = Math.max(
      0,
      tracks.findIndex((track) => track.id === wanted),
    );
    await this.load(tracks, index, session.positionMs, false);
  }

  async playTracks(tracks: Track[], startAt = 0): Promise<void> {
    const wanted = tracks[startAt];
    const playable = tracks.filter((track) => this.uriFor(track) !== null);
    const index = playable.findIndex((track) => track.id === wanted?.id);
    if (index < 0) {
      this.onError(
        wanted?.accessReason ?? "This track has nothing to play right now.",
      );
      return;
    }
    for (const track of playable) this.repository.saveTrack(track);
    await this.load(playable, index, 0, true);
  }

  async shuffleTracks(tracks: Track[]): Promise<void> {
    if (tracks.length === 0) return;
    await this.native.setShuffle(true);
    await this.playTracks(tracks, Math.floor(Math.random() * tracks.length));
  }

  async enqueue(tracks: Track[], next: boolean): Promise<number> {
    const playable = tracks.filter((track) => this.uriFor(track) !== null);
    if (playable.length === 0) return 0;
    for (const track of playable) this.repository.saveTrack(track);
    await this.native.insertInQueue(playable.map(this.toItem), next);
    return playable.length;
  }

  toggle = () =>
    this.state.isPlaying || (this.state.buffering && this.state.wantsToPlay)
      ? this.native.pause()
      : this.native.play();
  next = () => this.native.next();
  previous = () => this.native.previous();
  jumpTo = (index: number) => this.native.jumpTo(index);
  removeAt = (index: number) => this.native.removeFromQueue(index);

  async seek(positionMs: number): Promise<void> {
    // Move the bar at once; the player confirms a moment later.
    this.set({ positionMs, measuredAt: this.now() });
    await this.native.seekTo(positionMs);
  }

  async toggleShuffle(): Promise<void> {
    await this.native.setShuffle(!this.state.shuffle);
  }

  async cycleRepeat(): Promise<void> {
    const order: RepeatMode[] = ["off", "all", "one"];
    const next = order[(order.indexOf(this.state.repeat) + 1) % order.length]!;
    await this.native.setRepeat(next);
  }

  /** Takes deleted tracks out of the queue so it never points at a lost file. */
  async forget(trackIds: string[]): Promise<void> {
    const gone = new Set(trackIds);
    for (let index = this.state.queue.length - 1; index >= 0; index--) {
      const track = this.state.queue[index]!;
      const streamsLocally = this.queuedUris.get(track.id)?.startsWith("file:");
      if (gone.has(track.id) && streamsLocally)
        await this.native.removeFromQueue(index);
    }
  }

  saveSession(): void {
    const { queue, index } = this.state;
    const session: Session = {
      ids: queue.map((track) => track.id),
      index,
      positionMs: this.position(),
    };
    this.repository.setSetting(SESSION_KEY, JSON.stringify(session));
  }

  private position(): number {
    const { isPlaying, positionMs, measuredAt } = this.state;
    return isPlaying ? positionMs + (this.now() - measuredAt) : positionMs;
  }

  handle(event: NativePlayerEvent): void {
    if ("errorCode" in event) {
      void this.recover(event.errorCode);
      return;
    }
    let { queue } = this.state;
    if (event.queue) {
      const known = this.repository.tracksById(event.queue);
      queue = event.queue
        .map((id) => known.get(id))
        .filter((track) => track !== undefined);
    }
    this.set({
      queue,
      index: event.index,
      isPlaying: event.isPlaying,
      wantsToPlay: event.playWhenReady,
      buffering: event.playback === "buffering",
      positionMs: event.positionMs,
      measuredAt: this.now(),
      durationMs: event.durationMs || (queue[event.index]?.durationMs ?? 0),
      repeat: event.repeat,
      shuffle: event.shuffle,
    });
    if (event.isPlaying && event.trackId !== this.lastRecorded) {
      this.lastRecorded = event.trackId;
      if (event.trackId) this.repository.recordPlay(event.trackId, this.now());
      this.onPlayed();
    }
    if (event.queue || !event.isPlaying) this.saveSession();
  }

  /**
   * A track queued as a stream may have been downloaded since. If so, switch to
   * the local copy instead of reporting a network problem.
   */
  private async recover(code: string): Promise<void> {
    const { queue, index } = this.state;
    const track = queue[index];
    if (track) {
      const uri = this.uriFor(track);
      if (uri !== null && uri !== this.queuedUris.get(track.id)) {
        await this.load(queue, index, this.state.positionMs, true);
        return;
      }
    }
    this.onError(ERRORS[code] ?? ERRORS.unknown!);
  }

  private async load(
    tracks: Track[],
    index: number,
    positionMs: number,
    play: boolean,
  ): Promise<void> {
    this.queuedUris.clear();
    await this.native.setQueue(
      tracks.map(this.toItem),
      index,
      positionMs,
      play,
    );
  }

  private uriFor(track: Track): string | null {
    return this.localFiles(track.id)?.audioUri ?? track.streamUrl;
  }

  private toItem = (track: Track): NativeQueueItem => {
    const local = this.localFiles(track.id);
    const uri = local?.audioUri ?? track.streamUrl ?? "";
    this.queuedUris.set(track.id, uri);
    return {
      id: track.id,
      uri,
      title: track.title,
      artist: track.artist,
      album: track.album,
      artworkUri: local?.artworkUri ?? track.artworkUrl,
    };
  };

  private set(changes: Partial<PlayerState>): void {
    this.state = { ...this.state, ...changes };
    this.onChange(this.state);
  }
}
