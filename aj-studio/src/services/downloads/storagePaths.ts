import type {MusicTrack} from '../../types/music';

/**
 * Persistent app-specific external storage (Android scoped storage).
 *
 * Files live under Android/data/<package>/files/AJStudio/Downloads, which needs
 * no runtime storage permission on Android 7+ and survives app restarts and
 * reboots. The directory is removed when the app is uninstalled, which is the
 * expected behaviour for an app-managed music library.
 *
 * react-native-fs reads its path constants straight off the native module while
 * its own module body executes. Touching those constants at import time makes
 * the whole app crash on launch whenever the native module is unavailable, so
 * everything here is resolved lazily and defensively instead.
 */

interface RnfsStat {
  size: number;
  isFile: () => boolean;
}

interface RnfsDirEntry {
  path: string;
  size?: number;
  isFile: () => boolean;
  isDirectory: () => boolean;
}

interface RnfsModule {
  ExternalDirectoryPath?: string;
  DocumentDirectoryPath?: string;
  exists: (path: string) => Promise<boolean>;
  mkdir: (path: string) => Promise<string>;
  stat: (path: string) => Promise<RnfsStat>;
  unlink: (path: string) => Promise<void>;
  readDir: (path: string) => Promise<RnfsDirEntry[]>;
}

let cached: RnfsModule | null | undefined;

/** Loads react-native-fs on first use, never at import time. */
function rnfs(): RnfsModule {
  if (cached === undefined) {
    try {
      // Lazy require: evaluating react-native-fs eagerly can throw when the
      // native module is missing, which would take the whole app down at boot.
      cached = require('react-native-fs') as RnfsModule;
    } catch {
      cached = null;
    }
  }
  if (!cached) {
    throw new Error(
      'File storage is unavailable on this device. The native file module did not load.',
    );
  }
  return cached;
}

function externalDirectory(): string {
  const directory = rnfs().ExternalDirectoryPath;
  if (typeof directory !== 'string' || directory.length === 0) {
    throw new Error('External storage is unavailable on this device.');
  }
  return directory;
}

/** App-scoped download folder. Resolved on demand, never at import time. */
export function getDownloadsDirectory(): string {
  return `${externalDirectory()}/AJStudio/Downloads`;
}

/** App-scoped artwork cache folder. */
export function getArtworkDirectory(): string {
  return `${externalDirectory()}/AJStudio/Artwork`;
}

/** Private app documents folder. */
export function getDatabaseDirectory(): string {
  const directory = rnfs().DocumentDirectoryPath;
  if (typeof directory !== 'string' || directory.length === 0) {
    throw new Error('App storage is unavailable on this device.');
  }
  return directory;
}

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
  return `${getDownloadsDirectory()}/${name}`;
}

export async function ensureDownloadsDirectory(): Promise<string> {
  const directory = getDownloadsDirectory();
  const fs = rnfs();
  if (!(await fs.exists(directory))) await fs.mkdir(directory);
  return directory;
}

export async function fileExists(path?: string): Promise<boolean> {
  if (!path) return false;
  try {
    return await rnfs().exists(path);
  } catch {
    return false;
  }
}

export async function statFile(path: string): Promise<{size: number; exists: boolean}> {
  try {
    const stat = await rnfs().stat(path);
    return {size: Number(stat.size), exists: stat.isFile()};
  } catch {
    return {size: 0, exists: false};
  }
}

export async function removeFile(path: string): Promise<void> {
  try {
    const fs = rnfs();
    if (await fs.exists(path)) await fs.unlink(path);
  } catch {
    // Ignore cleanup failures.
  }
}

/** Total bytes currently used by the AJ STUDIO download folder. */
export async function folderSize(path?: string): Promise<number> {
  const root = path ?? getDownloadsDirectory();
  try {
    const fs = rnfs();
    if (!(await fs.exists(root))) return 0;
    const files = await fs.readDir(root);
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
