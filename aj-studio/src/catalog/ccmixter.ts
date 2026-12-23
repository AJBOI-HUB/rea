import { matchGenre } from "../domain/genres";
import { attributionFor, parseLicence } from "../domain/licence";
import type { Track } from "../domain/types";
import {
  asArray,
  asNumber,
  asObject,
  asText,
  durationMs,
  fetchJson,
  secure,
  type Json,
} from "./http";

const SOURCE = "ccMixter";
const PLAYABLE = ["mp3", "ogg", "m4a", "flac"];

export type CcmixterQuery = {
  search?: string;
  /** Matches uploads with any of these tags. */
  tags?: string[];
  user?: string;
  newest?: boolean;
  page?: number;
  limit?: number;
};

export async function fetchTracks({
  search,
  tags,
  user,
  newest = false,
  page = 1,
  limit = 20,
}: CcmixterQuery): Promise<Track[]> {
  const params = [
    "f=json",
    `limit=${limit}`,
    `offset=${(page - 1) * limit}`,
    `sort=${newest ? "date" : "rank"}`,
  ];
  if (search)
    params.push(`search=${encodeURIComponent(search)}`, "search_type=all");
  if (tags?.length)
    params.push(`tags=${tags.map(encodeURIComponent).join(",")}`, "type=any");
  if (user) params.push(`user=${encodeURIComponent(user)}`);
  const body = await fetchJson(
    SOURCE,
    `https://ccmixter.org/api/query?${params.join("&")}`,
  );
  return parseUploads(body);
}

export const parseUploads = (body: unknown): Track[] =>
  asArray(body)
    .map((upload) => toTrack(asObject(upload)))
    .filter((track) => track !== null);

function toTrack(upload: Json): Track | null {
  const id = asText(upload.upload_id);
  const title = asText(upload.upload_name);
  const sourceUrl = secure(asText(upload.file_page_url));
  const extra = asObject(upload.upload_extra);
  if (!id || !title || !sourceUrl || extra.nsfw === true) return null;

  // Uploads can carry stems and samples. The first playable file is the mix.
  const files = asArray(upload.files).map(asObject);
  const file = files.find((candidate) => {
    const info = asObject(candidate.file_format_info);
    return (
      asText(info["media-type"]) === "audio" &&
      PLAYABLE.includes(asText(info["default-ext"]) ?? "")
    );
  });
  if (!file) return null;

  const info = asObject(file.file_format_info);
  const url = secure(asText(file.download_url));
  const artist =
    asText(upload.user_real_name) ?? asText(upload.user_name) ?? "Unknown";
  const licence = parseLicence(asText(upload.license_url));
  const tags = (asText(upload.upload_tags) ?? "").split(",").filter(Boolean);
  const userTags = (asText(extra.usertags) ?? "").split(",").filter(Boolean);
  const allowed = licence.open && url !== null;
  return {
    id: `ccmixter:${id}`,
    source: "ccmixter",
    sourceId: id,
    title,
    artist,
    artistRef: asText(upload.user_name),
    album: null,
    albumRef: null,
    genre: matchGenre(tags) ?? userTags[0]?.replace(/_/g, " ") ?? null,
    year:
      /\b(?:19|20)\d{2}\b/.exec(asText(upload.upload_date_format) ?? "")?.[0] ??
      null,
    durationMs: durationMs(info.ps),
    artworkUrl: null,
    streamUrl: url,
    downloadUrl: allowed ? url : null,
    fileExtension: asText(info["default-ext"]) ?? "mp3",
    sizeBytes: asNumber(file.file_rawsize),
    md5: null,
    licence,
    attribution: attributionFor(title, artist, licence, sourceUrl),
    sourceUrl,
    access: url === null ? "none" : allowed ? "download" : "preview",
    accessReason: allowed
      ? null
      : "ccMixter lists this under a licence that doesn't clearly allow downloads.",
  };
}
