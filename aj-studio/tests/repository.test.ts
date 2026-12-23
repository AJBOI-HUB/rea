import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Repository } from "../src/db/repository";
import { openTestDatabase } from "./support/database";
import { track } from "./support/track";

const open = () => new Repository(openTestDatabase());

test("playlists, favourites and downloads survive a restart", () => {
  const folder = mkdtempSync(join(tmpdir(), "aj-"));
  const file = join(folder, "app.db");
  try {
    const first = openTestDatabase(file);
    const before = new Repository(first);
    const id = before.createPlaylist("Road trip", "Long drives", 1);
    before.addToPlaylist(id, [track("a"), track("b")], 2);
    before.setFavourite(track("a"), true, 3);
    before.saveDownload({
      track: track("a"),
      status: "completed",
      fileName: "a.mp3",
      artworkFile: null,
      bytes: 10,
      total: 10,
      durationMs: 1000,
      errorCode: null,
      errorMessage: null,
      createdAt: 1,
      completedAt: 2,
    });
    first.close();

    const second = openTestDatabase(file);
    const after = new Repository(second);
    expect(after.playlists()).toMatchObject([
      {
        name: "Road trip",
        description: "Long drives",
        count: 2,
        downloaded: 1,
      },
    ]);
    expect(after.playlistTracks(id).map((t) => t.title)).toEqual([
      "Song a",
      "Song b",
    ]);
    expect(after.favourites()).toHaveLength(1);
    expect(after.downloads()[0]).toMatchObject({
      status: "completed",
      fileName: "a.mp3",
    });
    second.close();
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test("playlists can be renamed, reordered, trimmed and deleted", () => {
  const repo = open();
  const id = repo.createPlaylist("Old", "", 1);
  expect(repo.addToPlaylist(id, [track("a"), track("b"), track("a")], 2)).toBe(
    2,
  );
  expect(repo.addToPlaylist(id, [track("b"), track("c")], 3)).toBe(1);
  repo.editPlaylist(id, "New", "Words", 4);
  repo.setPlaylistTracks(id, ["archive:test/c", "archive:test/a"], 5);
  expect(repo.playlists()[0]).toMatchObject({ name: "New", count: 2 });
  expect(repo.playlistTracks(id).map((t) => t.sourceId)).toEqual([
    "test/c",
    "test/a",
  ]);
  repo.deletePlaylist(id);
  expect(repo.playlists()).toEqual([]);
  expect(repo.playlistTracks(id)).toEqual([]);
});

test("saved tracks are searchable and wildcards are literal", () => {
  const repo = open();
  repo.saveTrack(track("a", { title: "100% Gold", artist: "Ada" }));
  repo.saveTrack(track("b", { title: "Silver" }));
  expect(repo.searchSaved("ada gold")).toHaveLength(1);
  expect(repo.searchSaved("%")).toHaveLength(1);
  expect(repo.searchSaved("_")).toHaveLength(0);
});

test("listening decides the favourite genres and the recent list", () => {
  const repo = open();
  repo.saveTrack(track("a", { genre: "Jazz" }));
  repo.saveTrack(track("b", { genre: "Reggae" }));
  repo.recordPlay("archive:test/a", 1);
  repo.recordPlay("archive:test/b", 2);
  repo.recordPlay("archive:test/b", 3);
  expect(repo.topGenres()).toEqual(["Reggae", "Jazz"]);
  expect(repo.recentlyPlayed().map((t) => t.genre)).toEqual(["Reggae", "Jazz"]);
});

test("recent searches ignore case and keep the newest first", () => {
  const repo = open();
  repo.addRecentSearch("piano", 1);
  repo.addRecentSearch("Drums", 2);
  repo.addRecentSearch("PIANO", 3);
  expect(repo.recentSearches()).toEqual(["PIANO", "Drums"]);
});
