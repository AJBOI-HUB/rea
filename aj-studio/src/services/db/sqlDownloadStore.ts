import type {SqlDatabase} from './database';
import type {DownloadJob, DownloadStatus} from '../../types/download';
import type {DownloadStore} from '../downloads/downloadEngine';

const ACTIVE: DownloadStatus[] = ['queued', 'connecting', 'downloading', 'paused', 'verifying'];

function rowToJob(row: Record<string, unknown>): DownloadJob {
  const track = JSON.parse(String(row.track_json));
  return {
    id: String(row.id),
    contentKey: String(row.content_key),
    track,
    status: String(row.status) as DownloadStatus,
    bytesWritten: Number(row.bytes_written ?? 0),
    totalBytes: row.total_bytes == null ? undefined : Number(row.total_bytes),
    nativeJobId: row.native_job_id == null ? undefined : Number(row.native_job_id),
    path: row.path == null ? undefined : String(row.path),
    partialPath: row.partial_path == null ? undefined : String(row.partial_path),
    sizeBytes: row.size_bytes == null ? undefined : Number(row.size_bytes),
    attempts: Number(row.attempts ?? 0),
    maxAttempts: Number(row.max_attempts ?? 3),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    finishedAt: row.finished_at == null ? undefined : Number(row.finished_at),
    error: row.error == null ? undefined : String(row.error),
    verified: Boolean(row.verified),
  };
}

export class SqlDownloadStore implements DownloadStore {
  constructor(private readonly database: SqlDatabase) {}

  async list(): Promise<DownloadJob[]> {
    const result = await this.database.execute(
      'SELECT * FROM downloads ORDER BY created_at DESC',
    );
    return result.rows.map(rowToJob);
  }

  async get(id: string): Promise<DownloadJob | null> {
    const result = await this.database.execute('SELECT * FROM downloads WHERE id = ?', [id]);
    return result.rows[0] ? rowToJob(result.rows[0]) : null;
  }

  async getByContentKey(contentKey: string): Promise<DownloadJob | null> {
    const result = await this.database.execute(
      'SELECT * FROM downloads WHERE content_key = ? LIMIT 1',
      [contentKey],
    );
    return result.rows[0] ? rowToJob(result.rows[0]) : null;
  }

  async save(job: DownloadJob): Promise<void> {
    await this.database.execute(
      `INSERT OR REPLACE INTO downloads (
        id, content_key, track_json, status, bytes_written, total_bytes, native_job_id,
        path, partial_path, size_bytes, attempts, max_attempts, created_at, updated_at,
        finished_at, error, verified
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        job.id,
        job.contentKey,
        JSON.stringify(job.track),
        job.status,
        job.bytesWritten,
        job.totalBytes ?? null,
        job.nativeJobId ?? null,
        job.path ?? null,
        job.partialPath ?? null,
        job.sizeBytes ?? null,
        job.attempts,
        job.maxAttempts,
        job.createdAt,
        job.updatedAt,
        job.finishedAt ?? null,
        job.error ?? null,
        job.verified ? 1 : 0,
      ],
    );
  }

  async update(id: string, patch: Partial<DownloadJob>): Promise<void> {
    const existing = await this.get(id);
    if (!existing) return;
    await this.save({...existing, ...patch});
  }

  async remove(id: string): Promise<void> {
    await this.database.execute('DELETE FROM downloads WHERE id = ?', [id]);
  }

  async clearFinished(): Promise<void> {
    const placeholders = ['completed', 'failed', 'cancelled'].map(() => '?').join(', ');
    await this.database.execute(
      `DELETE FROM downloads WHERE status IN (${placeholders})`,
      ['completed', 'failed', 'cancelled'],
    );
  }

  async countActive(): Promise<number> {
    const placeholders = ACTIVE.map(() => '?').join(', ');
    const result = await this.database.execute(
      `SELECT COUNT(*) AS count FROM downloads WHERE status IN (${placeholders})`,
      ACTIVE,
    );
    return Number(result.rows[0]?.count ?? 0);
  }
}
