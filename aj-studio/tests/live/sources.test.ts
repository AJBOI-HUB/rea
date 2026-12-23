import * as archive from "../../src/catalog/archive";
import * as ccmixter from "../../src/catalog/ccmixter";
import { Catalog, COLLECTIONS } from "../../src/catalog/catalog";
import * as jamendo from "../../src/catalog/jamendo";
import { Repository } from "../../src/db/repository";
import { downloadBlocker } from "../../src/domain/access";
import { GENRES } from "../../src/domain/genres";
import type { Track } from "../../src/domain/types";
import { openTestDatabase } from "../support/database";

jest.setTimeout(120_000);

const open = () => new Catalog(new Repository(openTestDatabase()), () => null);

/** Fetches the whole file, as the app would, and looks at what arrived. */
async function downloadCheck(track: Track): Promise<void> {
  expect(downloadBlocker(track)).toBeNull();
  const response = await fetch(track.downloadUrl!);
  expect(response.status).toBe(200);
  const bytes = Buffer.from(await response.arrayBuffer());
  expect(bytes.length).toBeGreaterThan(50_000);
  if (track.sizeBytes) expect(bytes.length).toBe(track.sizeBytes);
  const isMp3 =
    bytes.subarray(0, 3).toString() === "ID3" ||
    (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0);
  expect(isMp3).toBe(true);
  if (track.md5) {
    const { createHash } = await import("node:crypto");
    expect(createHash("md5").update(bytes).digest("hex")).toBe(track.md5);
  }
}

const smallest = (tracks: Track[]) =>
  tracks
    .filter((t) => t.fileExtension === "mp3" && t.access === "download")
    .sort((a, b) => (a.sizeBytes ?? 1e9) - (b.sizeBytes ?? 1e9))[0]!;

test("search returns genuine, licensed results from both sources", async () => {
  const page = await open().search("piano", { availability: "download" });
  expect(page.notices).toEqual([]);
  expect(page.releases.length).toBeGreaterThan(0);
  const sources = new Set(page.tracks.map((track) => track.source));
  expect(sources).toEqual(new Set(["archive", "ccmixter"]));
  for (const track of page.tracks) expect(downloadBlocker(track)).toBeNull();
});

test("an Internet Archive track downloads and matches its checksum", async () => {
  const [release] = await archive.popularReleases({ rows: 1 });
  const { tracks } = await archive.fetchRelease(release!.ref);
  await downloadCheck(smallest(tracks));
});

test("a ccMixter track downloads completely", async () => {
  await downloadCheck(smallest(await ccmixter.fetchTracks({ newest: true })));
});

test("streaming-only concerts are preview-only", async () => {
  const [release] = await archive.streamOnlyReleases({ rows: 1 });
  expect(release!.access).toBe("preview");
  const { tracks } = await archive.fetchRelease(release!.ref);
  expect(tracks.length).toBeGreaterThan(0);
  for (const track of tracks) expect(downloadBlocker(track)).not.toBeNull();
});

test("every collection has music", async () => {
  const catalog = open();
  for (const collection of COLLECTIONS) {
    const page = await collection.load(catalog, 1, () => {});
    expect({
      id: collection.id,
      notices: page.notices,
      empty: page.tracks.length + page.releases.length === 0,
    }).toEqual({ id: collection.id, notices: [], empty: false });
  }
});

test("genres answer, and counts are reported", async () => {
  const catalog = open();
  const counts: Record<string, string> = {};
  for (const genre of GENRES) {
    const page = await catalog.genre(genre, 1);
    expect(page.notices).toEqual([]);
    counts[genre.id] =
      `${page.releases.length} albums, ${page.tracks.length} songs`;
  }
  console.log(counts);
  const empty = GENRES.filter((g) => counts[g.id] === "0 albums, 0 songs");
  // Amapiano barely exists under open licences, so the app shows related music.
  expect(empty.filter((g) => !g.related)).toEqual([]);
});

test("Jamendo rejects a wrong key with a clear message", async () => {
  await expect(
    jamendo.fetchTracks("not-a-real-key", { search: "piano" }),
  ).rejects.toThrow("rejected the access key");
});
