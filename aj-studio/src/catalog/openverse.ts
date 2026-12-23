import { matchGenre } from "../domain/genres";
import { attributionFor, parseLicence } from "../domain/licence";
import type { Track } from "../domain/types";
import {
  asArray,
  asNumber,
  asObject,
  asText,
  asTexts,
  fetchJson,
  secure,
  type Json,
} from "./http";

/**
 * Openverse indexes Jamendo without needing a key, but it doesn't say whether
 * the artist allows downloads. Everything from here is therefore preview-only.
 * Anonymous use is limited to a few searches a day.
 */
export async function searchTracks(search: string, page = 1): Promise<Track[]> {
  const params = new URLSearchParams({
    q: search,
    category: "music",
    source: "jamendo",
    page_size: "20",
    page: String(page),
  });
  return parseResults(
    await fetchJson(
      "Openverse",
      `https://api.openverse.org/v1/audio/?${params}`,
      { attempts: 1 },
    ),
  );
}

export const parseResults = (body: unknown): Track[] =>
  asArray(asObject(body).results)
    .map((result) => toTrack(asObject(result)))
    .filter((track) => track !== null);

function toTrack(result: Json): Track | null {
  const id = asText(result.id);
  const title = asText(result.title);
  const sourceUrl = secure(asText(result.foreign_landing_url));
  if (!id || !title || !sourceUrl || result.mature === true) return null;
  const artist = asText(result.creator) ?? "Unknown artist";
  const licence = parseLicence(asText(result.license_url));
  const streamUrl = secure(asText(result.url));
  const genres = asTexts(result.genres ?? []);
  return {
    id: `openverse:${id}`,
    source: "openverse",
    sourceId: id,
    title,
    artist,
    artistRef: null,
    album: asText(asObject(result.audio_set).title),
    albumRef: null,
    genre: matchGenre(genres) ?? genres[0] ?? null,
    year: null,
    durationMs: asNumber(result.duration),
    artworkUrl: secure(asText(result.thumbnail)),
    streamUrl,
    downloadUrl: null,
    fileExtension: "mp3",
    sizeBytes: null,
    md5: null,
    licence,
    attribution:
      asText(result.attribution) ??
      attributionFor(title, artist, licence, sourceUrl),
    sourceUrl,
    access: streamUrl ? "preview" : "none",
    accessReason:
      "Openverse doesn't say whether the artist allows downloads, so AJ Studio only streams this one.",
  };
}
