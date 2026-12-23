import { create } from "zustand";

import type { Playlist } from "../db/repository";
import type { Track } from "../domain/types";
import type { Connection, Records } from "../downloads/manager";
import { IDLE_PLAYER, type PlayerState } from "../player/controller";

export const useDownloads = create<{ records: Records }>(() => ({
  records: {},
}));

export const usePlayer = create<PlayerState>(() => IDLE_PLAYER);

export const useLibrary = create<{
  favourites: Track[];
  recent: Track[];
  playlists: Playlist[];
}>(() => ({ favourites: [], recent: [], playlists: [] }));

export const useSettings = create<{
  wifiOnly: boolean;
  genres: string[];
  jamendoKey: string | null;
}>(() => ({ wifiOnly: false, genres: [], jamendoKey: null }));

export const useConnection = create<{ connection: Connection }>(() => ({
  connection: "wifi",
}));

/** How far the current import has got, or null when none is running. */
export const useImport = create<{
  progress: { done: number; total: number } | null;
}>(() => ({ progress: null }));

export type Dialog =
  | { kind: "track"; track: Track; playlistId?: number }
  | { kind: "addToPlaylist"; tracks: Track[] }
  | { kind: "playlist"; playlist?: Playlist; tracks?: Track[] }
  | {
      kind: "confirm";
      title: string;
      body: string;
      action: string;
      onConfirm: () => void;
    };

export const useOverlay = create<{
  dialog: Dialog | null;
  toast: { text: string; key: number } | null;
}>(() => ({ dialog: null, toast: null }));

export const openDialog = (dialog: Dialog) => useOverlay.setState({ dialog });
export const closeDialog = () => useOverlay.setState({ dialog: null });

let toastKey = 0;
export const showToast = (text: string) =>
  useOverlay.setState({ toast: { text, key: ++toastKey } });
