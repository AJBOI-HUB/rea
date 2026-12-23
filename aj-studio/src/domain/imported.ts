import type { Track } from "./types";

/** What Android reads from a song the listener picked on their phone. */
export type ImportedFile = {
  fileName: string;
  md5: string;
  bytes: number;
  durationMs: number;
  title: string | null;
  artist: string | null;
  album: string | null;
  genre: string | null;
  year: string | null;
  artworkFile: string | null;
};

const SITE = String.raw`(?:https?:\/\/)?(?:[\w-]+\.)+(?:com|net|org|info|ng|xyz|fm|me)(?:\.ng)?`;
const BRACKETED_SITE = new RegExp(String.raw`[([{]\s*${SITE}\s*[)\]}]`, "gi");
const EDGE_SITE = new RegExp(
  String.raw`^${SITE}(?=$|[\s_|-])[\s_|-]*|(?:^|[\s_|-]+)${SITE}$`,
  "gi",
);

/** Drops the web address many sites write into song tags and file names. */
export function cleanTag(value: string | null): string | null {
  const cleaned = (value ?? "")
    .replace(BRACKETED_SITE, " ")
    .trim()
    .replace(EDGE_SITE, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || null;
}

function namesFromFile(displayName: string): {
  title: string;
  artist: string | null;
} {
  const name = displayName.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/_/g, " ");
  const cleaned = cleanTag(name) ?? name;
  const split = /^(.+?)\s+[-–—]\s+(.+)$/.exec(cleaned);
  if (!split) return { title: cleaned || "Untitled song", artist: null };
  // "03 - Title" is a track number, not an artist.
  const artist = /^\d{1,3}$/.test(split[1]!) ? null : split[1]!;
  return { title: split[2]!, artist };
}

/** The same file always gets the same id, so it can't be added twice. */
export function trackFromImport(
  file: ImportedFile,
  displayName: string,
): Track {
  const named = namesFromFile(displayName);
  return {
    id: `phone:${file.md5}`,
    source: "phone",
    sourceId: file.md5,
    title: cleanTag(file.title) ?? named.title,
    artist: cleanTag(file.artist) ?? named.artist ?? "Unknown artist",
    artistRef: null,
    album: cleanTag(file.album),
    albumRef: null,
    genre: cleanTag(file.genre),
    year: /\d{4}/.exec(file.year ?? "")?.[0] ?? null,
    durationMs: file.durationMs || null,
    artworkUrl: null,
    streamUrl: null,
    downloadUrl: null,
    fileExtension: file.fileName.split(".").pop() ?? "mp3",
    sizeBytes: file.bytes,
    md5: file.md5,
    licence: {
      name: "Your own file",
      url: null,
      open: false,
      requiresAttribution: false,
      nonCommercial: false,
      noDerivatives: false,
      shareAlike: false,
    },
    attribution: "",
    sourceUrl: "",
    access: "none",
    accessReason:
      "This song came from your phone's files. Add the file again to play it.",
  };
}
