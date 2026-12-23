import type {DownloadJob} from '../../types/download';
import type {MusicTrack} from '../../types/music';
import {makeId, trackKey} from '../../utils/id';
import {isActiveStatus} from '../../types/download';

export class DownloadNotPermittedError extends Error {
  constructor(public readonly trackId: string) {
    super(
      'This track has no download offer. Only catalogue items that explicitly permit downloading can be saved.',
    );
    this.name = 'DownloadNotPermittedError';
  }
}

export class DownloadError extends Error {
  constructor(
    message: string,
    public readonly retryable = true,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'DownloadError';
  }
}

export interface DownloadProgress {
  bytesWritten: number;
  totalBytes?: number;
}

export interface DownloadResult {
  path: string;
  sizeBytes: number;
}

export interface VerificationOutcome {
  valid: boolean;
  sizeBytes: number;
  format?: string;
  reason?: string;
}

/**
 * Native boundary. Implemented with react-native-fs on Android and with an
 * in-memory fake in tests, so the whole queue state machine is unit tested.
 */
export interface DownloadTransport {
  start(
    job: DownloadJob,
    onProgress: (progress: DownloadProgress) => void,
  ): Promise<DownloadResult>;
  pause(job: DownloadJob): Promise<void>;
  resume(job: DownloadJob, onProgress: (progress: DownloadProgress) => void): Promise<DownloadResult>;
  cancel(job: DownloadJob): Promise<void>;
  verify(job: DownloadJob): Promise<VerificationOutcome>;
  remove(path: string): Promise<void>;
}

export interface DownloadStore {
  list(): Promise<DownloadJob[]>;
  get(id: string): Promise<DownloadJob | null>;
  getByContentKey(contentKey: string): Promise<DownloadJob | null>;
  save(job: DownloadJob): Promise<void>;
  update(id: string, patch: Partial<DownloadJob>): Promise<void>;
  remove(id: string): Promise<void>;
  clearFinished(): Promise<void>;
}

export interface EngineOptions {
  maxConcurrent?: number;
  maxAttempts?: number;
  /** ms between automatic retries, multiplied by attempt number. */
  retryBaseMs?: number;
  now?: () => number;
  schedule?: (fn: () => void, delayMs: number) => unknown;
  clearSchedule?: (handle: unknown) => void;
  persistProgressEveryMs?: number;
}

export interface EnqueueResult {
  job: DownloadJob;
  duplicate: boolean;
}

type Listener = (job: DownloadJob) => void;

function normalizeUrl(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return url.trim();
  }
}

export function contentKeyFor(track: MusicTrack): string {
  const url = normalizeUrl(track.download?.url);
  return url ? `url:${url}` : trackKey(track.source, track.sourceId);
}

export class DownloadEngine {
  private readonly listeners = new Set<Listener>();
  private readonly jobs = new Map<string, DownloadJob>();
  private readonly pending: string[] = [];
  private readonly running = new Set<string>();
  private readonly timers = new Map<string, unknown>();
  private readonly lastEmit = new Map<string, number>();
  private readonly lastPersist = new Map<string, number>();
  private readonly maxConcurrent: number;
  private readonly maxAttempts: number;
  private readonly retryBaseMs: number;
  private readonly now: () => number;
  private readonly schedule: (fn: () => void, delayMs: number) => unknown;
  private readonly clearSchedule: (handle: unknown) => void;
  private readonly persistProgressEveryMs: number;
  private hydrated = false;
  private disposed = false;

  constructor(
    private readonly store: DownloadStore,
    private readonly transport: DownloadTransport,
    options: EngineOptions = {},
  ) {
    this.maxConcurrent = Math.max(1, options.maxConcurrent ?? 3);
    this.maxAttempts = Math.max(1, options.maxAttempts ?? 3);
    this.retryBaseMs = options.retryBaseMs ?? 1500;
    this.now = options.now ?? (() => Date.now());
    this.schedule =
      options.schedule ?? ((fn, delay) => setTimeout(fn, delay) as unknown as ReturnType<typeof setTimeout>);
    this.clearSchedule =
      options.clearSchedule ??
      ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
    this.persistProgressEveryMs = options.persistProgressEveryMs ?? 1000;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getJobs(): DownloadJob[] {
    return Array.from(this.jobs.values()).sort((a, b) => b.createdAt - a.createdAt);
  }

  getJob(id: string): DownloadJob | undefined {
    return this.jobs.get(id);
  }

  getQueue(): DownloadJob[] {
    return this.getJobs().filter(job => isActiveStatus(job.status));
  }

  getCompleted(): DownloadJob[] {
    return this.getJobs().filter(job => job.status === 'completed');
  }

  async hydrate(): Promise<void> {
    if (this.hydrated) return;
    const stored = await this.store.list();
    for (const job of stored) {
      const stale = job.status === 'connecting' || job.status === 'downloading' || job.status === 'verifying';
      if (stale) {
        this.jobs.set(job.id, {
          ...job,
          status: 'paused',
          error: 'Download was interrupted. Tap resume to continue.',
        });
      } else if (job.status === 'queued') {
        this.jobs.set(job.id, {
          ...job,
          status: 'paused',
          error: 'Download was interrupted. Tap resume to continue.',
        });
      } else {
        this.jobs.set(job.id, job);
      }
    }
    this.hydrated = true;
    await Promise.all(
      Array.from(this.jobs.values())
        .filter(job => job.error === 'Download was interrupted. Tap resume to continue.')
        .map(job => this.store.update(job.id, {status: job.status, error: job.error})),
    );
  }

  /**
   * Adds a track to the queue. Throws DownloadNotPermittedError when the track
   * has no explicit download offer (this is what keeps YouTube out of downloads).
   */
  async enqueue(track: MusicTrack): Promise<EnqueueResult> {
    if (this.disposed) throw new DownloadError('Download engine is not running', false);
    if (!track.download || !track.download.allowsDownload) {
      throw new DownloadNotPermittedError(track.id);
    }
    const contentKey = contentKeyFor(track);
    const existing =
      this.jobs.get(contentKey) ??
      Array.from(this.jobs.values()).find(job => job.contentKey === contentKey) ??
      (await this.store.getByContentKey(contentKey));
    if (existing) {
      if (!this.jobs.has(existing.id)) this.jobs.set(existing.id, existing);
      return {job: existing, duplicate: true};
    }

    const now = this.now();
    const job: DownloadJob = {
      id: makeId('dl'),
      contentKey,
      track,
      status: 'queued',
      bytesWritten: 0,
      totalBytes: track.download.sizeBytes,
      attempts: 0,
      maxAttempts: this.maxAttempts,
      createdAt: now,
      updatedAt: now,
    };
    this.jobs.set(job.id, job);
    await this.persist(job, true);
    this.emit(job);
    this.pending.push(job.id);
    this.pump();
    return {job, duplicate: false};
  }

  async pause(id: string): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) return;
    this.removeFromPending(id);
    if (job.status === 'queued') {
      await this.setJob(id, {status: 'paused', error: undefined});
      return;
    }
    if (job.status !== 'downloading' && job.status !== 'connecting') return;
    await this.setJob(id, {status: 'paused', error: undefined});
    try {
      await this.transport.pause(job);
    } catch (error) {
      // Pausing is best-effort: the job stays in a paused state so it can be resumed.
      this.emitError(toError(error), job);
    }
  }

  async resume(id: string): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) return;
    if (job.status === 'completed' || job.status === 'downloading' || job.status === 'connecting') {
      return;
    }
    this.removeFromPending(id);
    await this.setJob(id, {status: 'queued', error: undefined});
    this.pending.push(id);
    this.pump();
  }

  async cancel(id: string): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) return;
    this.removeFromPending(id);
    this.clearTimer(id);
    await this.setJob(id, {status: 'cancelled'});
    if (job.status === 'downloading' || job.status === 'connecting' || job.status === 'paused') {
      try {
        await this.transport.cancel(job);
      } catch (error) {
        this.emitError(toError(error), job);
      }
    }
    const partial = job.partialPath ?? job.path;
    if (partial && job.status !== 'completed') {
      try {
        await this.transport.remove(partial);
      } catch {
        // Ignore cleanup failures — the record is still cancelled.
      }
    }
    await this.setJob(id, {
      status: 'cancelled',
      partialPath: undefined,
      path: undefined,
      error: undefined,
    });
    this.pump();
  }

  async retry(id: string): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) return;
    this.clearTimer(id);
    this.removeFromPending(id);
    await this.setJob(id, {
      status: 'queued',
      error: undefined,
      bytesWritten: 0,
      attempts: job.status === 'failed' ? job.attempts : job.attempts,
    });
    this.pending.push(id);
    this.pump();
  }

  async remove(id: string): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) return;
    this.clearTimer(id);
    this.removeFromPending(id);
    const path = job.path ?? job.partialPath;
    if (path) {
      try {
        await this.transport.remove(path);
      } catch {
        // The database record is removed regardless.
      }
    }
    this.jobs.delete(id);
    this.running.delete(id);
    await this.store.remove(id);
    this.pump();
  }

  async clearFinished(): Promise<void> {
    for (const job of this.getJobs()) {
      if (!isActiveStatus(job.status)) {
        this.jobs.delete(job.id);
      }
    }
    await this.store.clearFinished();
    this.pump();
  }

  dispose(): void {
    this.disposed = true;
    for (const timer of this.timers.values()) this.clearSchedule(timer);
    this.timers.clear();
    this.listeners.clear();
  }

  private pump(): void {
    if (this.disposed) return;
    while (this.running.size < this.maxConcurrent && this.pending.length > 0) {
      const id = this.pending.shift();
      if (!id) break;
      const job = this.jobs.get(id);
      if (!job || job.status !== 'queued') continue;
      void this.run(id);
    }
  }

  private async run(id: string): Promise<void> {
    const initial = this.jobs.get(id);
    if (!initial) return;
    this.running.add(id);
    try {
      const job = this.jobs.get(id)!;
      await this.setJob(id, {
        status: 'connecting',
        attempts: job.attempts + 1,
        error: undefined,
      });
      const onProgress = (progress: DownloadProgress) => {
        this.handleProgress(id, progress);
      };
      const resuming = Boolean(job.partialPath);
      const result = resuming
        ? await this.transport.resume(this.jobs.get(id)!, onProgress)
        : await this.transport.start(this.jobs.get(id)!, onProgress);

      await this.setJob(id, {status: 'verifying', partialPath: result.path});
      const verification = await this.transport.verify(this.jobs.get(id)!);
      if (!verification.valid) {
        await this.transport.remove(result.path).catch(() => undefined);
        throw new DownloadError(
          verification.reason ?? 'Downloaded file failed verification',
          true,
          'VERIFICATION_FAILED',
        );
      }
      await this.setJob(id, {
        status: 'completed',
        bytesWritten: verification.sizeBytes,
        totalBytes: verification.sizeBytes,
        sizeBytes: verification.sizeBytes,
        path: result.path,
        partialPath: undefined,
        verified: true,
        finishedAt: this.now(),
        error: undefined,
      });
    } catch (error) {
      const current = this.jobs.get(id);
      if (current && (current.status === 'paused' || current.status === 'cancelled')) {
        // Pause/cancel aborted the in-flight request on purpose.
      } else {
        await this.handleFailure(id, toError(error));
      }
    } finally {
      this.running.delete(id);
      this.pump();
    }
  }

  private async handleFailure(id: string, error: Error): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) return;
    const retryable = error instanceof DownloadError ? error.retryable : true;
    const canRetry = retryable && job.attempts < job.maxAttempts;
    const verificationFailed =
      error instanceof DownloadError && error.code === 'VERIFICATION_FAILED';
    await this.setJob(id, {
      status: 'failed',
      error: error.message,
      partialPath: verificationFailed ? undefined : job.partialPath,
    });
    this.emitError(error, this.jobs.get(id));
    if (canRetry) {
      const delay = this.retryBaseMs * job.attempts;
      const handle = this.schedule(() => {
        this.timers.delete(id);
        const current = this.jobs.get(id);
        if (current && current.status === 'failed') {
          void this.retry(id);
        }
      }, delay);
      this.timers.set(id, handle);
    }
  }

  private handleProgress(id: string, progress: DownloadProgress): void {
    const job = this.jobs.get(id);
    if (!job) return;
    const now = this.now();
    const next: DownloadJob = {
      ...job,
      status: job.status === 'connecting' ? 'downloading' : job.status,
      bytesWritten: progress.bytesWritten,
      totalBytes: progress.totalBytes ?? job.totalBytes,
      updatedAt: now,
      partialPath: job.partialPath,
    };
    this.jobs.set(id, next);
    const lastEmit = this.lastEmit.get(id) ?? 0;
    if (now - lastEmit >= 150) {
      this.lastEmit.set(id, now);
      this.emit(next);
    }
    const lastPersist = this.lastPersist.get(id) ?? 0;
    if (now - lastPersist >= this.persistProgressEveryMs) {
      this.lastPersist.set(id, now);
      void this.store.save(next);
    }
  }

  private async setJob(id: string, patch: Partial<DownloadJob>): Promise<void> {
    const current = this.jobs.get(id);
    if (!current) return;
    const next: DownloadJob = {...current, ...patch, updatedAt: this.now()};
    this.jobs.set(id, next);
    await this.persist(next, true);
    this.emit(next);
  }

  private async persist(job: DownloadJob, immediate: boolean): Promise<void> {
    if (!immediate) {
      const last = this.lastPersist.get(job.id) ?? 0;
      if (this.now() - last < this.persistProgressEveryMs) return;
      this.lastPersist.set(job.id, this.now());
    } else {
      this.lastPersist.set(job.id, this.now());
    }
    try {
      await this.store.save(job);
    } catch (error) {
      this.emitError(toError(error), job);
    }
  }

  private emit(job: DownloadJob): void {
    for (const listener of this.listeners) {
      try {
        listener({...job});
      } catch {
        // Listener failures must never break the download pipeline.
      }
    }
  }

  private emitError(error: Error, job?: DownloadJob): void {
    if (job) this.emit(job);
    console.warn('[AJ STUDIO] download error', error.message, job?.id ?? '');
  }

  private removeFromPending(id: string): void {
    const index = this.pending.indexOf(id);
    if (index >= 0) this.pending.splice(index, 1);
  }

  private clearTimer(id: string): void {
    const handle = this.timers.get(id);
    if (handle !== undefined) {
      this.clearSchedule(handle);
      this.timers.delete(id);
    }
  }
}

export function toError(value: unknown): Error {
  if (value instanceof Error) return value;
  return new Error(typeof value === 'string' ? value : 'Unknown download error');
}
