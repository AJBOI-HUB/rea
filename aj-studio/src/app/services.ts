import * as DocumentPicker from "expo-document-picker";
import * as Network from "expo-network";
import * as SecureStore from "expo-secure-store";
import { AppState, PermissionsAndroid, Platform } from "react-native";

import AjNative, { type NativeImportResult } from "../../modules/aj-native";
import { Catalog } from "../catalog/catalog";
import { openAppDatabase } from "../db/expoDatabase";
import { Repository } from "../db/repository";
import { downloadBlocker } from "../domain/access";
import type { ImportedFile } from "../domain/imported";
import type { Track } from "../domain/types";
import { DownloadManager, type Connection } from "../downloads/manager";
import { PlayerController } from "../player/controller";
import { plural } from "../ui/format";
import {
  showToast,
  useConnection,
  useDownloads,
  useImport,
  useLibrary,
  usePlayer,
  useSettings,
} from "./stores";

const JAMENDO_KEY = "jamendo.clientId";
const BUILT_IN_JAMENDO_KEY =
  process.env.EXPO_PUBLIC_JAMENDO_CLIENT_ID?.trim() || null;

export const repository = new Repository(openAppDatabase());

export const catalog = new Catalog(
  repository,
  () => useSettings.getState().jamendoKey,
);

const manager = new DownloadManager(AjNative, repository, (records) =>
  useDownloads.setState({ records }),
);

/** The copy on this phone, or null when the track has to be streamed. */
export function localFiles(trackId: string) {
  const record = useDownloads.getState().records[trackId];
  if (record?.status !== "completed") return null;
  return {
    audioUri: AjNative.fileUri(record.fileName),
    artworkUri: record.artworkFile
      ? AjNative.fileUri(record.artworkFile)
      : null,
  };
}

export const player = new PlayerController(
  AjNative,
  repository,
  localFiles,
  (state) => usePlayer.setState(state),
  showToast,
  () => useLibrary.setState({ recent: repository.recentlyPlayed() }),
);

export function refreshLibrary(): void {
  useLibrary.setState({
    favourites: repository.favourites(),
    recent: repository.recentlyPlayed(),
    playlists: repository.playlists(),
  });
}

function connectionOf(state: Network.NetworkState): Connection {
  if (
    state.isConnected === false ||
    state.type === Network.NetworkStateType.NONE
  )
    return "none";
  return state.type === Network.NetworkStateType.CELLULAR ? "mobile" : "wifi";
}

async function applyConnection(connection: Connection): Promise<void> {
  useConnection.setState({ connection });
  await manager.setConditions(connection, useSettings.getState().wifiOnly);
}

let started: Promise<void> | null = null;

export function startServices(): Promise<void> {
  started ??= start();
  return started;
}

async function start(): Promise<void> {
  useSettings.setState({
    wifiOnly: repository.setting("wifiOnly") === "1",
    genres: JSON.parse(repository.setting("genres") ?? "[]") as string[],
    jamendoKey:
      (await SecureStore.getItemAsync(JAMENDO_KEY).catch(() => null)) ??
      BUILT_IN_JAMENDO_KEY,
  });
  refreshLibrary();

  AjNative.addListener("onDownload", (event) => {
    manager.handle(event);
    if (event.status === "completed") refreshLibrary();
  });
  AjNative.addListener("onPlayer", (event) => player.handle(event));
  AppState.addEventListener("change", (state) => {
    if (state === "background") player.saveSession();
  });

  // Connection first, so unfinished downloads respect the Wi-Fi setting.
  const network = await Network.getNetworkStateAsync().catch(() => null);
  if (network) await applyConnection(connectionOf(network));
  Network.addNetworkStateListener((state) => {
    void applyConnection(connectionOf(state));
  });

  await manager.restore();
  await player.restore();
}

/** Asked at the first download, when the reason for it is obvious. */
async function requestNotifications(): Promise<void> {
  if (Platform.OS !== "android" || Number(Platform.Version) < 33) return;
  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  if (!(await PermissionsAndroid.check(permission)))
    await PermissionsAndroid.request(permission);
}

// Actions shared by many screens

export async function download(track: Track): Promise<void> {
  const blocker = downloadBlocker(track);
  if (blocker) {
    showToast(blocker);
    return;
  }
  await requestNotifications();
  const result = await manager.start(track);
  showToast(
    {
      started: `Downloading “${track.title}”`,
      waiting: "Waiting for Wi-Fi. You can change this in Settings.",
      exists: "This track is already in your downloads.",
      blocked: "The download couldn't be started. Try again.",
    }[result],
  );
}

export async function downloadAll(tracks: Track[]): Promise<void> {
  const allowed = tracks.filter((track) => downloadBlocker(track) === null);
  if (allowed.length === 0) {
    showToast("None of these tracks can be downloaded.");
    return;
  }
  await requestNotifications();
  const count = await manager.startAll(allowed);
  showToast(
    count === 0
      ? "All of these are already in your downloads."
      : `Added ${count} ${count === 1 ? "track" : "tracks"} to the queue`,
  );
}

const IMPORT_ERRORS: Record<string, string> = {
  unreadable: "couldn't be opened",
  unsupported: "isn't audio this phone can play",
  no_space: "doesn't fit. Free up some storage and try again",
};

/** Lets the listener pick songs already on the phone and keeps a copy of each. */
export async function importSongs(): Promise<void> {
  if (useImport.getState().progress) return;
  const picked = await DocumentPicker.getDocumentAsync({
    type: "audio/*",
    multiple: true,
    copyToCacheDirectory: false,
  }).catch(() => null);
  if (!picked) {
    showToast("This phone's file picker couldn't be opened.");
    return;
  }
  if (picked.canceled) return;
  const files = picked.assets;
  let added = 0;
  let existing = 0;
  let failure: { name: string; code: string } | null = null;
  let failed = 0;
  useImport.setState({ progress: { done: 0, total: files.length } });
  try {
    // Restoring clears files it doesn't know, so it has to finish first.
    await startServices();
    for (const [index, file] of files.entries()) {
      const result = await AjNative.importFile(file.uri, file.name).catch(
        () => ({ errorCode: "unreadable" as const }),
      );
      if (result.errorCode) {
        failed++;
        failure ??= { name: file.name, code: result.errorCode };
        if (result.errorCode === "no_space") break;
      } else if (manager.addImported(asImported(result), file.name)) added++;
      else existing++;
      useImport.setState({
        progress: { done: index + 1, total: files.length },
      });
    }
  } finally {
    useImport.setState({ progress: null });
    refreshLibrary();
  }
  const parts: string[] = [];
  if (added > 0) parts.push(`Added ${plural(added, "song")}.`);
  if (existing > 0) parts.push(`${existing} already here.`);
  if (failure) {
    parts.push(`“${failure.name}” ${IMPORT_ERRORS[failure.code]}.`);
    if (failed > 1) parts.push(`${failed - 1} more failed.`);
  }
  showToast(parts.join(" "));
}

const asImported = (result: NativeImportResult): ImportedFile => ({
  fileName: result.fileName!,
  md5: result.md5!,
  bytes: result.bytes!,
  durationMs: result.durationMs ?? 0,
  title: result.title ?? null,
  artist: result.artist ?? null,
  album: result.album ?? null,
  genre: result.genre ?? null,
  year: result.year ?? null,
  artworkFile: result.artworkFile ?? null,
});

export const pauseDownload = (id: string) => manager.pause(id);
export const resumeDownload = (id: string) => manager.resume(id);
export const cancelDownload = (id: string) => manager.cancel(id);

export async function deleteDownloads(ids: string[]): Promise<void> {
  await player.forget(ids);
  await manager.remove(ids);
  refreshLibrary();
  showToast(ids.length === 1 ? "Deleted" : `${ids.length} deleted`);
}

export function toggleFavourite(track: Track): void {
  const isFavourite = useLibrary
    .getState()
    .favourites.some((favourite) => favourite.id === track.id);
  repository.setFavourite(track, !isFavourite, Date.now());
  refreshLibrary();
  showToast(isFavourite ? "Removed from favourites" : "Added to favourites");
}

export async function addToQueue(track: Track, next: boolean): Promise<void> {
  const added = await player.enqueue([track], next);
  showToast(
    added === 0
      ? "This track has nothing to play right now."
      : next
        ? "Plays next"
        : "Added to the queue",
  );
}

export async function setWifiOnly(wifiOnly: boolean): Promise<void> {
  repository.setSetting("wifiOnly", wifiOnly ? "1" : "0");
  useSettings.setState({ wifiOnly });
  await manager.setConditions(useConnection.getState().connection, wifiOnly);
}

/** The most recent pick goes first, because it leads the suggestions. */
export function toggleGenre(id: string): void {
  const chosen = useSettings.getState().genres;
  const genres = chosen.includes(id)
    ? chosen.filter((item) => item !== id)
    : [id, ...chosen];
  repository.setSetting("genres", JSON.stringify(genres));
  useSettings.setState({ genres });
}

export async function setJamendoKey(value: string): Promise<void> {
  const key = value.trim();
  if (key) await SecureStore.setItemAsync(JAMENDO_KEY, key);
  else await SecureStore.deleteItemAsync(JAMENDO_KEY);
  useSettings.setState({ jamendoKey: key || BUILT_IN_JAMENDO_KEY });
}

export const storageInfo = () => AjNative.storageInfo();
