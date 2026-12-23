import type { SourceId, Track } from "./types";

const DOWNLOAD_HOSTS: Record<SourceId, RegExp | null> = {
  archive: /(^|\.)archive\.org$/,
  ccmixter: /(^|\.)ccmixter\.org$/,
  jamendo: /(^|\.)jamendo\.com$/,
  openverse: null,
};

/** Why a track can't be downloaded, or null when it can. */
export function downloadBlocker(track: Track): string | null {
  if (track.access === "none") {
    return track.accessReason ?? "The source has no playable file for this.";
  }
  if (track.access === "preview" || !track.downloadUrl) {
    return (
      track.accessReason ??
      "This track is preview-only. The source hasn't given permission to download it."
    );
  }
  if (!track.licence.open) {
    return "This track has no open licence, so it can't be downloaded.";
  }
  const host = /^https:\/\/([^/:?#]+)/.exec(track.downloadUrl)?.[1];
  if (!host || !DOWNLOAD_HOSTS[track.source]?.test(host.toLowerCase())) {
    return "The download link doesn't belong to the track's source.";
  }
  return null;
}
