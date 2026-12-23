import { parseLicence } from "../../src/domain/licence";
import type { Track } from "../../src/domain/types";

export function track(id: string, changes: Partial<Track> = {}): Track {
  const url = `https://archive.org/download/test/${id}.mp3`;
  return {
    id: `archive:test/${id}`,
    source: "archive",
    sourceId: `test/${id}`,
    title: `Song ${id}`,
    artist: "Test Artist",
    artistRef: "Test Artist",
    album: "Test Album",
    albumRef: "test",
    genre: "Jazz",
    year: "2020",
    durationMs: 180_000,
    artworkUrl: null,
    streamUrl: url,
    downloadUrl: url,
    fileExtension: "mp3",
    sizeBytes: 1000,
    md5: null,
    licence: parseLicence("https://creativecommons.org/licenses/by/4.0/"),
    attribution: "",
    sourceUrl: "https://archive.org/details/test",
    access: "download",
    accessReason: null,
    ...changes,
  };
}

export const previewTrack = (id: string) =>
  track(id, {
    access: "preview",
    downloadUrl: null,
    accessReason: "Streaming only.",
  });
