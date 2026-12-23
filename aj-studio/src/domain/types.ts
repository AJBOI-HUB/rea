export type SourceId = "archive" | "jamendo" | "openverse" | "phone";

export const SOURCE_NAMES: Record<SourceId, string> = {
  archive: "Internet Archive",
  jamendo: "Jamendo",
  openverse: "Openverse",
  phone: "Added from phone",
};

export type Licence = {
  /** Short label, for example "CC BY-NC 4.0". */
  name: string;
  url: string | null;
  /** True only for a recognised Creative Commons or public-domain licence. */
  open: boolean;
  requiresAttribution: boolean;
  nonCommercial: boolean;
  noDerivatives: boolean;
  shareAlike: boolean;
};

/**
 * download: the licence and the source both permit saving a copy.
 * preview: the source streams it, but gives no permission to keep a copy.
 * none: the source has no file this phone can play.
 */
export type Access = "download" | "preview" | "none";

export type Track = {
  id: string;
  source: SourceId;
  sourceId: string;
  title: string;
  artist: string;
  /** How the source identifies the artist when it isn't the display name. */
  artistRef: string | null;
  album: string | null;
  albumRef: string | null;
  genre: string | null;
  year: string | null;
  durationMs: number | null;
  artworkUrl: string | null;
  streamUrl: string | null;
  downloadUrl: string | null;
  fileExtension: string;
  sizeBytes: number | null;
  md5: string | null;
  licence: Licence;
  attribution: string;
  sourceUrl: string;
  access: Access;
  accessReason: string | null;
};

export type Release = {
  id: string;
  source: SourceId;
  ref: string;
  title: string;
  artist: string;
  artworkUrl: string | null;
  genre: string | null;
  year: string | null;
  licence: Licence;
  sourceUrl: string;
  access: Access;
};

export type ReleaseDetail = Release & { tracks: Track[] };
