import type { NativePlayerState, NativeQueueItem } from "../modules/aj-native";
import { Repository } from "../src/db/repository";
import type { Track } from "../src/domain/types";
import {
  IDLE_PLAYER,
  PlayerController,
  type PlayerNative,
  type PlayerState,
} from "../src/player/controller";
import { openTestDatabase } from "./support/database";
import { track } from "./support/track";

const IDLE: NativePlayerState = {
  index: 0,
  trackId: null,
  isPlaying: false,
  playWhenReady: false,
  playback: "idle",
  positionMs: 0,
  durationMs: 0,
  repeat: "off",
  shuffle: false,
};

function setUp(repository = new Repository(openTestDatabase())) {
  const queues: {
    items: NativeQueueItem[];
    index: number;
    positionMs: number;
    play: boolean;
  }[] = [];
  const calls: string[] = [];
  const note = (name: string) => async () => void calls.push(name);
  const native: PlayerNative = {
    getPlayer: async () => IDLE,
    setQueue: async (items, index, positionMs, play) =>
      void queues.push({ items, index, positionMs, play }),
    insertInQueue: note("insert"),
    removeFromQueue: async (index) => void calls.push(`remove ${index}`),
    jumpTo: note("jump"),
    play: note("play"),
    pause: note("pause"),
    next: note("next"),
    previous: note("previous"),
    seekTo: note("seek"),
    setRepeat: async (mode) => void calls.push(`repeat ${mode}`),
    setShuffle: note("shuffle"),
  };
  const downloaded = new Set<string>();
  const errors: string[] = [];
  let state: PlayerState = IDLE_PLAYER;
  const player = new PlayerController(
    native,
    repository,
    (id) =>
      downloaded.has(id)
        ? { audioUri: `file:///music/${id}`, artworkUri: null }
        : null,
    (next) => (state = next),
    (message) => errors.push(message),
    () => {},
    () => 0,
  );
  const report = (tracks: Track[], changes: Partial<NativePlayerState>) =>
    player.handle({
      ...IDLE,
      queue: tracks.map((t) => t.id),
      trackId: tracks[changes.index ?? 0]?.id ?? null,
      ...changes,
    });
  return {
    player,
    queues,
    calls,
    downloaded,
    errors,
    repository,
    report,
    state: () => state,
  };
}

test("plays the local file when there is one", async () => {
  const { player, queues, downloaded } = setUp();
  downloaded.add(track("a").id);
  await player.playTracks([track("a"), track("b")], 1);
  expect(queues[0]).toMatchObject({ index: 1, play: true });
  expect(queues[0]!.items.map((item) => item.uri)).toEqual([
    "file:///music/archive:test/a",
    track("b").streamUrl,
  ]);
});

test("skips unplayable tracks without losing the chosen one", async () => {
  const { player, queues, errors } = setUp();
  const silent = track("x", { streamUrl: null, access: "none" });
  await player.playTracks([silent, track("a"), track("b")], 2);
  expect(queues[0]).toMatchObject({ index: 1 });
  expect(queues[0]!.items).toHaveLength(2);
  await player.playTracks([silent]);
  expect(errors).toHaveLength(1);
});

test("the last queue returns paused after a restart", async () => {
  const first = setUp();
  const tracks = [track("a"), track("b")];
  await first.player.playTracks(tracks);
  first.report(tracks, { index: 1, positionMs: 42_000 });

  const second = setUp(first.repository);
  await second.player.restore();
  expect(second.queues[0]).toMatchObject({
    index: 1,
    positionMs: 42_000,
    play: false,
  });
});

test("a stream that drops continues from the copy downloaded since", async () => {
  const { player, queues, downloaded, errors, report } = setUp();
  await player.playTracks([track("a")]);
  report([track("a")], { isPlaying: true, positionMs: 9000 });
  downloaded.add(track("a").id);
  player.handle({ errorCode: "network" });
  expect(queues[1]).toMatchObject({ positionMs: 9000, play: true });
  expect(errors).toEqual([]);
});

test("a dropped stream with no local copy explains itself once", async () => {
  const { player, queues, errors, report } = setUp();
  await player.playTracks([track("a")]);
  report([track("a")], { isPlaying: true });
  player.handle({ errorCode: "network" });
  expect(queues).toHaveLength(1);
  expect(errors[0]).toContain("isn't downloaded");
});

test("pausing works while a track is still loading", async () => {
  const { player, calls, report } = setUp();
  await player.playTracks([track("a")]);
  report([track("a")], { playWhenReady: true, playback: "buffering" });
  await player.toggle();
  report([track("a")], { playWhenReady: true, playback: "ended" });
  await player.toggle();
  expect(calls).toEqual(["pause", "play"]);
});

test("repeat cycles and deleted files leave the queue", async () => {
  const { player, calls, downloaded, report } = setUp();
  const tracks = [track("a"), track("b")];
  downloaded.add(track("a").id);
  await player.playTracks(tracks);
  report(tracks, { repeat: "all" });
  await player.cycleRepeat();
  await player.forget(tracks.map((t) => t.id));
  expect(calls).toEqual(["repeat one", "remove 0"]);
});

test("listening is recorded once per play", async () => {
  const { player, repository, report } = setUp();
  await player.playTracks([track("a")]);
  report([track("a")], { isPlaying: true });
  report([track("a")], { isPlaying: false });
  report([track("a")], { isPlaying: true });
  expect(repository.recentlyPlayed()).toHaveLength(1);
});
