import {
  DownloadEngine,
  DownloadError,
  DownloadNotPermittedError,
  contentKeyFor,
  type DownloadStore,
  type DownloadTransport,
  type DownloadProgress,
} from '../src/services/downloads/downloadEngine';
import type {DownloadJob} from '../src/types/download';
import type {MusicTrack} from '../src/types/music';

const makeTrack = (overrides: Partial<MusicTrack> = {}): MusicTrack => ({
  id: 'jamendo:123',
  source: 'jamendo',
  sourceId: '123',
  title: 'Golden Hour',
  artist: 'AJ Studio',
  album: 'Test Album',
  durationSec: 210,
  artwork: 'https://example.com/art.jpg',
  sourceUrl: 'https://www.jamendo.com/track/123',
  kind: 'downloadable',
  download: {
    url: 'https://cdn.example.com/audio/123.mp3',
    format: 'mp3',
    sizeBytes: 1000,
    licenseName: 'CC BY 4.0',
    attribution: 'AJ Studio — Golden Hour · Jamendo · CC BY 4.0',
    allowsDownload: true,
  },
  ...overrides,
});

const youtubeTrack = (): MusicTrack =>
  makeTrack({
    id: 'youtube:abcdefghijk',
    source: 'youtube',
    sourceId: 'abcdefghijk',
    kind: 'streaming',
    download: undefined,
  });

class MemoryDownloadStore implements DownloadStore {
  readonly jobs = new Map<string, DownloadJob>();

  async list(): Promise<DownloadJob[]> {
    return Array.from(this.jobs.values());
  }

  async get(id: string): Promise<DownloadJob | null> {
    return this.jobs.get(id) ?? null;
  }

  async getByContentKey(contentKey: string): Promise<DownloadJob | null> {
    return Array.from(this.jobs.values()).find(job => job.contentKey === contentKey) ?? null;
  }

  async save(job: DownloadJob): Promise<void> {
    this.jobs.set(job.id, {...job});
  }

  async update(id: string, patch: Partial<DownloadJob>): Promise<void> {
    const existing = this.jobs.get(id);
    if (existing) this.jobs.set(id, {...existing, ...patch});
  }

  async remove(id: string): Promise<void> {
    this.jobs.delete(id);
  }

  async clearFinished(): Promise<void> {
    for (const [id, job] of this.jobs) {
      if (['completed', 'failed', 'cancelled'].includes(job.status)) this.jobs.delete(id);
    }
  }
}

class FakeTransport implements DownloadTransport {
  readonly supportsPauseResume = true;
  readonly files = new Map<string, {bytes: number; valid: boolean}>();
  readonly paused = new Set<string>();
  readonly cancelled = new Set<string>();
  started: DownloadJob[] = [];
  resumed: DownloadJob[] = [];
  verifyValid = true;
  startError?: Error;
  gate?: () => Promise<void>;

  async start(job: DownloadJob, onProgress: (progress: DownloadProgress) => void) {
    this.started.push(job);
    job.path = job.path ?? `/data/${job.id}.mp3`;
    job.partialPath = job.path;
    onProgress({bytesWritten: 400, totalBytes: 1000});
    if (this.gate) await this.gate();
    if (this.paused.has(job.id)) {
      throw new DownloadError('Download paused', true, 'PAUSED');
    }
    if (this.cancelled.has(job.id)) {
      throw new DownloadError('Download cancelled', false, 'CANCELLED');
    }
    if (this.startError) throw this.startError;
    onProgress({bytesWritten: 1000, totalBytes: 1000});
    this.files.set(job.path, {bytes: 1000, valid: this.verifyValid});
    return {path: job.path, sizeBytes: 1000};
  }

  async resume(job: DownloadJob, onProgress: (progress: DownloadProgress) => void) {
    this.resumed.push(job);
    onProgress({bytesWritten: 1000, totalBytes: 1000});
    const path = job.path ?? `/data/${job.id}.mp3`;
    this.files.set(path, {bytes: 1000, valid: this.verifyValid});
    return {path, sizeBytes: 1000};
  }

  async pause(job: DownloadJob): Promise<void> {
    this.paused.add(job.id);
  }

  async cancel(job: DownloadJob): Promise<void> {
    this.cancelled.add(job.id);
    if (job.path) this.files.delete(job.path);
  }

  async verify(job: DownloadJob) {
    const file = this.files.get(job.path ?? '');
    if (!file) return {valid: false, sizeBytes: 0, reason: 'file missing'};
    return {
      valid: file.valid,
      sizeBytes: file.bytes,
      reason: file.valid ? undefined : 'not an audio container',
    };
  }

  async remove(path: string): Promise<void> {
    this.files.delete(path);
  }
}

async function waitFor(
  predicate: () => boolean,
  timeoutMs = 2000,
): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error('Timed out waiting for condition');
    await new Promise(resolve => setTimeout(resolve, 5));
  }
}

function createEngine(overrides: Partial<{maxConcurrent: number}> = {}) {
  const store = new MemoryDownloadStore();
  const transport = new FakeTransport();
  const scheduled: Array<() => void> = [];
  const engine = new DownloadEngine(store, transport, {
    now: () => Date.now(),
    maxConcurrent: overrides.maxConcurrent ?? 3,
    schedule: fn => {
      scheduled.push(fn);
      return scheduled.length;
    },
    clearSchedule: () => undefined,
  });
  return {engine, store, transport, scheduled};
}

describe('contentKeyFor', () => {
  it('dedupes by normalised file URL', () => {
    const a = makeTrack({id: 'jamendo:1', source: 'jamendo', sourceId: '1'});
    const b = makeTrack({id: 'openverse:2', source: 'openverse', sourceId: '2'});
    expect(contentKeyFor(a)).toBe(contentKeyFor(b));
  });

  it('falls back to the track key when no URL exists', () => {
    const track = youtubeTrack();
    expect(contentKeyFor(track)).toBe('youtube:abcdefghijk');
  });
});

describe('DownloadEngine', () => {
  it('downloads, verifies and persists a legal track', async () => {
    const {engine, store, transport} = createEngine();
    const track = makeTrack();
    const result = await engine.enqueue(track);
    expect(result.duplicate).toBe(false);

    await waitFor(() => engine.getJob(result.job.id)?.status === 'completed');

    const job = engine.getJob(result.job.id)!;
    expect(job.verified).toBe(true);
    expect(job.sizeBytes).toBe(1000);
    expect(job.path).toContain(result.job.id);
    expect(store.jobs.size).toBe(1);
    expect(transport.files.size).toBe(1);
    engine.dispose();
  });

  it('refuses YouTube tracks — no download offer exists', async () => {
    const {engine} = createEngine();
    await expect(engine.enqueue(youtubeTrack())).rejects.toBeInstanceOf(DownloadNotPermittedError);
    expect(engine.getJobs()).toHaveLength(0);
    engine.dispose();
  });

  it('prevents duplicate downloads of the same file', async () => {
    const {engine, store} = createEngine();
    const first = await engine.enqueue(makeTrack());
    const second = await engine.enqueue(makeTrack());
    expect(second.duplicate).toBe(true);
    expect(second.job.id).toBe(first.job.id);
    expect(store.jobs.size).toBe(1);
    engine.dispose();
  });

  it('pauses and resumes from the partial file', async () => {
    const {engine, transport} = createEngine();
    let release!: () => void;
    transport.gate = () => new Promise<void>(resolve => (release = resolve));

    const {job} = await engine.enqueue(makeTrack());
    await waitFor(() => engine.getJob(job.id)?.status === 'downloading');

    await engine.pause(job.id);
    expect(engine.getJob(job.id)?.status).toBe('paused');
    expect(transport.paused.has(job.id)).toBe(true);

    release();
    await new Promise(resolve => setTimeout(resolve, 30));
    await waitFor(() => engine.getJob(job.id)?.status === 'paused');

    await engine.resume(job.id);
    await waitFor(() => engine.getJob(job.id)?.status === 'completed');
    expect(transport.resumed).toHaveLength(1);
    expect(engine.getJob(job.id)?.verified).toBe(true);
    engine.dispose();
  });

  it('cancels and deletes the partial file', async () => {
    const {engine, transport} = createEngine();
    let release!: () => void;
    transport.gate = () => new Promise<void>(resolve => (release = resolve));
    const {job} = await engine.enqueue(makeTrack());
    await waitFor(() => engine.getJob(job.id)?.status === 'downloading');
    await engine.cancel(job.id);
    expect(engine.getJob(job.id)?.status).toBe('cancelled');
    expect(transport.cancelled.has(job.id)).toBe(true);
    expect(transport.files.has(job.path ?? '')).toBe(false);
    release();
    await new Promise(resolve => setTimeout(resolve, 30));
    expect(engine.getJob(job.id)?.status).toBe('cancelled');
    engine.dispose();
  });

  it('marks a file invalid when verification fails and removes it', async () => {
    const {engine, transport} = createEngine();
    transport.verifyValid = false;
    const {job} = await engine.enqueue(makeTrack());
    await waitFor(() => engine.getJob(job.id)?.status === 'failed');
    const failed = engine.getJob(job.id)!;
    expect(failed.error).toContain('not an audio container');
    expect(failed.partialPath).toBeUndefined();
    expect(transport.files.size).toBe(0);
    engine.dispose();
  });

  it('retries a failed download and succeeds', async () => {
    const {engine, transport} = createEngine();
    transport.startError = new DownloadError('network down');
    const {job} = await engine.enqueue(makeTrack());
    await waitFor(() => engine.getJob(job.id)?.status === 'failed');
    expect(engine.getJob(job.id)?.error).toContain('network down');

    transport.startError = undefined;
    await engine.retry(job.id);
    await waitFor(() => engine.getJob(job.id)?.status === 'completed');
    expect(engine.getJob(job.id)?.attempts).toBeGreaterThanOrEqual(2);
    engine.dispose();
  });

  it('honours the concurrency limit', async () => {
    const {engine, transport} = createEngine({maxConcurrent: 2});
    let release!: () => void;
    const gatePromise = new Promise<void>(resolve => (release = resolve));
    transport.gate = () => gatePromise;

    const jobs = await Promise.all(
      Array.from({length: 5}, (_, index) =>
        engine.enqueue(makeTrack({id: `jamendo:${index}`, sourceId: String(index), download: {
          url: `https://cdn.example.com/audio/${index}.mp3`,
          format: 'mp3',
          sizeBytes: 1000,
          licenseName: 'CC BY 4.0',
          attribution: 'x',
          allowsDownload: true,
        }})),
      ),
    );
    await waitFor(
      () => jobs.filter(entry => engine.getJob(entry.job.id)?.status === 'downloading').length === 2,
    );
    const running = jobs.filter(entry => engine.getJob(entry.job.id)?.status === 'downloading');
    const queued = jobs.filter(entry => engine.getJob(entry.job.id)?.status === 'queued');
    expect(running).toHaveLength(2);
    expect(queued).toHaveLength(3);

    release();
    await waitFor(() => jobs.every(entry => engine.getJob(entry.job.id)?.status === 'completed'));
    engine.dispose();
  });

  it('hydrates interrupted downloads as paused', async () => {
    const {engine, store} = createEngine();
    const now = Date.now();
    await store.save({
      id: 'dl_old',
      contentKey: 'url:https://cdn.example.com/old.mp3',
      track: makeTrack({id: 'jamendo:old', sourceId: 'old'}),
      status: 'downloading',
      bytesWritten: 500,
      totalBytes: 1000,
      attempts: 1,
      maxAttempts: 3,
      createdAt: now,
      updatedAt: now,
      partialPath: '/data/old.mp3',
    });
    await engine.hydrate();
    const job = engine.getJob('dl_old')!;
    expect(job.status).toBe('paused');
    expect(job.error).toContain('interrupted');
    engine.dispose();
  });
});
