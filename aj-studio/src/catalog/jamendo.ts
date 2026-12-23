import { matchGenre } from "../domain/genres";
import { attributionFor, parseLicence } from "../domain/licence";
import type { Track } from "../domain/types";
import {
  asArray,
  asNumber,
  asObject,
  asText,
  asTexts,
  CatalogError,
  fetchJson,
  secure,
  type Json,
} from "./http";

const SOURCE = "Jamendo";

export type JamendoQuery = {
  search?: string;
  tag?: string;
  artist?: string;
  albumId?: string;
  newest?: boolean;
  page?: number;
  limit?: number;
};

export async function fetchTracks(
  clientId: string,
  { search, tag, artist, albumId, newest, page = 1, limit = 20 }: JamendoQuery,
): Promise<Track[]> {
  const params = new URLSearchParams({
    client_id: clientId,
    format: "json",
    limit: String(limit),
    offset: String((page - 1) * limit),
    include: "musicinfo",
    audioformat: "mp32",
    audiodlformat: "mp32",
    imagesize: "400",
    type: "single albumtrack",
  });
  if (search) params.set("search", search);
  if (tag) params.set("fuzzytags", tag);
  if (artist) params.set("artist_id", artist);
  if (albumId) params.set("album_id", albumId);
  if (newest) params.set("order", "releasedate_desc");
  const body = asObject(
    await fetchJson(SOURCE, `https://api.jamendo.com/v3.0/tracks/?${params}`),
  );
  return parseTracks(body);
}

export function parseTracks(body: Json): Track[] {
  const headers = asObject(body.headers);
  if (asText(headers.status) !== "success") {
    // Jamendo answers 200 with a code: 5 is an invalid key, 6 the rate limit.
    const code = asNumber(headers.code);
    throw new CatalogError(
      SOURCE,
      code === 5 ? "auth" : code === 6 ? "busy" : "server",
    );
  }
  return asArray(body.results)
    .map((result) => toTrack(asObject(result)))
    .filter((track) => track !== null);
}

function toTrack(result: Json): Track | null {
  const id = asText(result.id);
  const title = asText(result.name);
  if (!id || !title) return null;
  const artist = asText(result.artist_name) ?? "Unknown artist";
  const licence = parseLicence(asText(result.license_ccurl));
  const sourceUrl =
    secure(asText(result.shareurl)) ?? `https://www.jamendo.com/track/${id}`;
  const streamUrl = secure(asText(result.audio));
  const downloadUrl = secure(asText(result.audiodownload));
  // Artists can switch downloads off, and Jamendo requires apps to honour it.
  const artistAllows = result.audiodownload_allowed === true;
  const allowed = artistAllows && licence.open && downloadUrl !== null;
  const tags = asTexts(asObject(asObject(result.musicinfo).tags).genres ?? []);
  const seconds = asNumber(result.duration);
  return {
    id: `jamendo:${id}`,
    source: "jamendo",
    sourceId: id,
    title,
    artist,
    artistRef: asText(result.artist_id),
    album: asText(result.album_name),
    albumRef: asText(result.album_id),
    genre: matchGenre(tags) ?? tags[0] ?? null,
    year: asText(result.releasedate)?.slice(0, 4) ?? null,
    durationMs: seconds ? seconds * 1000 : null,
    artworkUrl: secure(asText(result.image) ?? asText(result.album_image)),
    streamUrl,
    downloadUrl: allowed ? downloadUrl : null,
    fileExtension: "mp3",
    sizeBytes: null,
    md5: null,
    licence,
    attribution: attributionFor(title, artist, licence, sourceUrl),
    sourceUrl,
    access: allowed ? "download" : streamUrl ? "preview" : "none",
    accessReason: allowed
      ? null
      : artistAllows
        ? "Jamendo lists no open licence for this track."
        : "The artist has turned off downloads for this track on Jamendo.",
  };
}
