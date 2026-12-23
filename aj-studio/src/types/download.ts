import type {MusicTrack} from './music';

export type DownloadStatus =
  | 'queued'
  | 'connecting'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'completed'
  | 'failed'
  | 'cancelled';

export const DOWNLOAD_STATUS_LABEL: Record<DownloadStatus, string> = {
  queued: 'Queued',
  connecting: 'Connecting',
  downloading: 'Downloading',
  paused: 'Paused',
  verifying: 'Verifying',
  completed: 'Ready offline',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

export const ACTIVE_DOWNLOAD_STATUSES: DownloadStatus[] = [
  'queued',
  'connecting',
  'downloading',
  'paused',
  'verifying',
];

export const TERMINAL_DOWNLOAD_STATUSES: DownloadStatus[] = [
  'completed',
  'failed',
  'cancelled',
];

export function isActiveStatus(status: DownloadStatus): boolean {
  return ACTIVE_DOWNLOAD_STATUSES.includes(status);
}

export interface DownloadJob {
  /** Internal id. */
  id: string;
  /** Dedupe key — `${source}:${sourceId}` or the file URL. */
  contentKey: string;
  track: MusicTrack;
  status: DownloadStatus;
  /** Bytes received so far. */
  bytesWritten: number;
  /** Total bytes expected, when the server reports it. */
  totalBytes?: number;
  /** Native download-manager job id (react-native-fs). */
  nativeJobId?: number;
  /** Final file path once complete. */
  path?: string;
  /** Partial file path while paused. */
  partialPath?: string;
  /** Verified size on disk after completion. */
  sizeBytes?: number;
  attempts: number;
  maxAttempts: number;
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
  error?: string;
  /** True when verification confirmed a real audio container. */
  verified?: boolean;
}

export interface StorageSummary {
  trackCount: number;
  totalBytes: number;
  largestTrack?: {title: string; bytes: number};
  byFormat: {format: string; count: number; bytes: number}[];
}
