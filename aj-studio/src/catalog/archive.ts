import { matchGenre, type Genre } from "../domain/genres";
import { attributionFor, parseLicence } from "../domain/licence";
import type { Access, Release, ReleaseDetail, Track } from "../domain/types";
import {
  asArray,
  asNumber,
  asObject,
  asText,
  asTexts,
  durationMs,
  fetchJson,
  type Json,
} from "./http";

const SOURCE = "Internet Archive";
const FIELDS =
  "identifier,title,creator,licenseurl,subject,date,access-restricted-item";

/**
 * Netlabels are run by the labels themselves and the second collection is the
 * Archive's copy of the Free Music Archive. Open community uploads are left out
 * because their licence claims are often wrong.
 */
const LICENSED =
  "mediatype:audio AND (collection:netlabels OR collection:freemusicarchive) AND licenseurl:*creativecommons.org*";
/** Concert recordings that bands allow the Archive to stream, not give away. */
const STREAM_ONLY = "collection:etree AND collection:stream_only";

const words = (text: string) =>
  text
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((word) => word && !/^(and|or|not|to)$/i.test(word))
    .slice(0, 8);

const quote = (text: string) => `"${text.replace(/["\\]/g, " ").trim()}"`;

export function textClause(text: string): string | null {
  const terms = words(text);
  if (terms.length === 0) return null;
  return terms
    .map((term) => `(title:${term} OR creator:${term} OR subject:${term})`)
    .join(" AND ");
}

export const subjectClause = (subjects: string[]) =>
  `subject:(${subjects.map(quote).join(" OR ")})`;

type Query = { clause?: string | null; page?: number; rows?: number };

async function query(
  scope: string,
  { clause, page = 1, rows = 20 }: Query,
  sort?: string,
): Promise<Release[]> {
  const params = [
    `q=${encodeURIComponent(clause ? `${scope} AND (${clause})` : scope)}`,
    `fl[]=${FIELDS}`,
    `rows=${rows}`,
    `page=${page}`,
    "output=json",
  ];
  if (sort) params.push(`sort[]=${encodeURIComponent(sort)}`);
  const body = asObject(
    await fetchJson(
      SOURCE,
      `https://archive.org/advancedsearch.php?${params.join("&")}`,
    ),
  );
  return asArray(asObject(body.response).docs)
    .map((doc) => toRelease(asObject(doc)))
    .filter((release) => release !== null);
}

export const searchReleases = (options: Query) => query(LICENSED, options);
export const newestReleases = (options: Query) =>
  query(LICENSED, options, "publicdate desc");
export const popularReleases = (options: Query) =>
  query(LICENSED, options, "downloads desc");
export const publicDomainReleases = (options: Query) =>
  query(`${LICENSED} AND licenseurl:*publicdomain*`, options, "downloads desc");
export const freeMusicArchiveReleases = (options: Query) =>
  query(
    `${LICENSED} AND collection:freemusicarchive`,
    options,
    "downloads desc",
  );
export const soundtrackReleases = (options: Query) =>
  popularReleases({
    ...options,
    clause: subjectClause(["soundtrack", "film music", "film score"]),
  });
export const streamOnlyReleases = (options: Query) =>
  query(STREAM_ONLY, options, "downloads desc");
export const genreReleases = (genre: Genre, options: Query) =>
  popularReleases({ ...options, clause: subjectClause(genre.archive) });
export const relatedReleases = (subjects: string[], options: Query) =>
  popularReleases({ ...options, clause: subjectClause(subjects) });
export const artistReleases = (artist: string, options: Query) =>
  popularReleases({ ...options, clause: `creator:${quote(artist)}` });

/** Titles and artists that start with what the user has typed. */
export async function suggest(text: string): Promise<string[]> {
  const terms = words(text);
  if (terms.length === 0) return [];
  const clause = terms
    .map((term, index) =>
      index === terms.length - 1
        ? `(title:${term}* OR creator:${term}*)`
        : `(title:${term} OR creator:${term})`,
    )
    .join(" AND ");
  const releases = await popularReleases({ clause, rows: 10 });
  const last = terms[terms.length - 1]!.toLowerCase();
  return releases.flatMap((release) =>
    [release.artist, release.title].filter((name) =>
      name.toLowerCase().includes(last),
    ),
  );
}

function licensedAccess(open: boolean, restricted: boolean): Access {
  return open && !restricted ? "download" : "preview";
}

const isRestricted = (meta: Json) =>
  asText(meta["access-restricted-item"]) === "true" ||
  asTexts(meta.collection).includes("stream_only");

const subjectsOf = (meta: Json) =>
  asTexts(meta.subject).flatMap((subject) =>
    subject
      .split(/[;,]/)
      .map((part) => part.trim())
      .filter(Boolean),
  );

function toRelease(meta: Json): Release | null {
  const ref = asText(meta.identifier);
  if (!ref) return null;
  const licence = parseLicence(asText(meta.licenseurl));
  const subjects = subjectsOf(meta);
  return {
    id: `archive:${ref}`,
    source: "archive",
    ref,
    title: asTexts(meta.title)[0] ?? ref,
    artist: asTexts(meta.creator).join(", ") || "Unknown artist",
    artworkUrl: `https://archive.org/services/img/${encodeURIComponent(ref)}`,
    genre: matchGenre(subjects) ?? subjects[0] ?? null,
    year: asText(meta.date)?.slice(0, 4) ?? null,
    licence,
    sourceUrl: `https://archive.org/details/${encodeURIComponent(ref)}`,
    access: licensedAccess(licence.open, isRestricted(meta)),
  };
}

const EXTENSIONS = ["mp3", "ogg", "opus", "m4a", "flac", "wav"];
const extensionOf = (name: string) =>
  name.slice(name.lastIndexOf(".") + 1).toLowerCase();

/** Lower is better: full-quality MP3 first, then other formats Android plays. */
function formatRank(file: Json): number {
  const format = asText(file.format) ?? "";
  const extension = extensionOf(asText(file.name) ?? "");
  if (/64kbps/i.test(format)) return 3;
  return extension === "mp3" ? 0 : EXTENSIONS.indexOf(extension) + 3;
}

const encodePath = (path: string) =>
  path.split("/").map(encodeURIComponent).join("/");

/** Uploaders often leave the file name as the title. Tidy, never invent. */
export function tidyTitle(title: string): string {
  const withoutExtension = title.replace(
    /\.(mp3|ogg|flac|wav|m4a|opus|aiff?)$/i,
    "",
  );
  if (withoutExtension.includes(" ")) return withoutExtension;
  return (
    withoutExtension
      .replace(/^\d{1,3}[-_.]+(?=\D)/, "")
      .replace(/_+/g, " ")
      .trim() || title
  );
}

export async function fetchRelease(ref: string): Promise<ReleaseDetail> {
  const body = asObject(
    await fetchJson(
      SOURCE,
      `https://archive.org/metadata/${encodeURIComponent(ref)}`,
      { timeoutMs: 20_000 },
    ),
  );
  return parseRelease(ref, body);
}

export function parseRelease(ref: string, body: Json): ReleaseDetail {
  const meta = { ...asObject(body.metadata), identifier: ref };
  const release = toRelease(meta)!;

  const recordings = new Map<string, Json[]>();
  for (const entry of asArray(body.files)) {
    const file = asObject(entry);
    const name = asText(file.name);
    if (!name || !EXTENSIONS.includes(extensionOf(name))) continue;
    if (asText(file.private) === "true") continue;
    const original = asText(file.original) ?? name;
    const group = recordings.get(original);
    if (group) group.push(file);
    else recordings.set(original, [file]);
  }

  // Titles usually sit on the original even when we play a derivative.
  const files = asArray(body.files).map(asObject);
  const byName = new Map(files.map((file) => [asText(file.name), file]));

  const tracks = [...recordings.entries()].map(([original, candidates]) => {
    const file = [...candidates].sort(
      (a, b) => formatRank(a) - formatRank(b),
    )[0]!;
    const source = byName.get(original) ?? file;
    const read = (key: string) => asText(file[key]) ?? asText(source[key]);
    const name = asText(file.name)!;
    const title = tidyTitle(read("title") ?? original);
    const artist = read("artist") ?? read("creator") ?? release.artist;
    const url = `https://archive.org/download/${encodeURIComponent(ref)}/${encodePath(name)}`;
    const track: Track = {
      id: `archive:${ref}/${original}`,
      source: "archive",
      sourceId: `${ref}/${original}`,
      title,
      artist,
      artistRef: release.artist,
      album: release.title,
      albumRef: ref,
      genre: matchGenre(asTexts(source.genre)) ?? release.genre,
      year: release.year,
      durationMs: durationMs(file.length) ?? durationMs(source.length),
      artworkUrl: release.artworkUrl,
      streamUrl: url,
      downloadUrl: release.access === "download" ? url : null,
      fileExtension: extensionOf(name),
      sizeBytes: asNumber(asText(file.size)),
      md5: asText(file.md5),
      licence: release.licence,
      attribution: attributionFor(
        title,
        artist,
        release.licence,
        release.sourceUrl,
      ),
      sourceUrl: release.sourceUrl,
      access: release.access,
      accessReason:
        release.access === "download"
          ? null
          : isRestricted(meta)
            ? "The Internet Archive offers this recording for streaming only."
            : "The Internet Archive lists no open licence for this recording.",
    };
    const number = Number.parseInt(read("track") ?? "", 10);
    return { track, name: original, number };
  });

  tracks.sort((a, b) => {
    const numbered = Number.isFinite(a.number) && Number.isFinite(b.number);
    return (
      (numbered ? a.number - b.number : 0) ||
      a.name.localeCompare(b.name, "en", { numeric: true })
    );
  });
  return { ...release, tracks: tracks.map(({ track }) => track) };
}
