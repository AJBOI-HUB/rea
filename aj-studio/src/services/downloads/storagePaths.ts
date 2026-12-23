import RNFS from 'react-native-fs';
import type {MusicTrack} from '../../types/music';

/**
 * Persistent app-specific external storage (Android scoped storage).
 *
 * Files live under Android/data/<package>/files/AJStudio/Downloads, which needs
 * no runtime storage permission on Android 7+ and survives app restarts and
 * reboots. The directory is removed when the app is uninstalled, which is the
 * expected behaviour for an app-managed music library.
 */
export const downloadsDirectory = `${RNFS.ExternalDirectoryPath}/AJStudio/Downloads`;
export const artworkDirectory = `${RNFS.ExternalDirectoryPath}/AJStudio/Artwork`;
export const databaseDirectory = RNFS.DocumentDirectoryPath;

export function sanitizeFileName(value: string, max = 64): string {
  return (
    value
      .normalize('NFKD')
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max) || 'track'
  );
}

export function trackFilePath(track: MusicTrack): string {
  const format = track.download?.format || 'mp3';
  const name = `${sanitizeFileName(track.artist)} - ${sanitizeFileName(track.title)} [${sanitizeFileName(
    track.sourceId,
    24,
  )}].${format.replace(/[^a-z0-9]/gi, '')}`;
  return `${downloadsDirectory}/${name}`;
}

export async function ensureDownloadsDirectory(): Promise<string> {
  const exists = await RNFS.exists(downloadsDirectory);
  if (!exists) await RNFS.mkdir(downloadsDirectory);
  return downloadsDirectory;
}

export async function fileExists(path?: string): Promise<boolean> {
  if (!path) return false;
  try {
    return await RNFS.exists(path);
  } catch {
    return false;
  }
}

export async function statFile(path: string): Promise<{size: number; exists: boolean}> {
  try {
    const stat = await RNFS.stat(path);
    return {size: Number(stat.size), exists: stat.isFile()};
  } catch {
    return {size: 0, exists: false};
  }
}

export async function removeFile(path: string): Promise<void> {
  try {
    if (await RNFS.exists(path)) await RNFS.unlink(path);
  } catch {
    // Ignore cleanup failures.
  }
}

/** Total bytes currently used by the AJ STUDIO download folder. */
export async function folderSize(path = downloadsDirectory): Promise<number> {
  try {
    if (!(await RNFS.exists(path))) return 0;
    const files = await RNFS.readDir(path);
    let total = 0;
    for (const file of files) {
      if (file.isFile()) total += Number(file.size ?? 0);
      else if (file.isDirectory()) total += await folderSize(file.path);
    }
    return total;
  } catch {
    return 0;
  }
}
