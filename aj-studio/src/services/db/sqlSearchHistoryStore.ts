import type {SqlDatabase} from './database';
import type {SearchHistoryEntry} from '../../types/library';
import {makeId} from '../../utils/id';

export class SqlSearchHistoryStore {
  constructor(private readonly database: SqlDatabase) {}

  async list(limit = 12): Promise<SearchHistoryEntry[]> {
    const result = await this.database.execute(
      'SELECT id, query, created_at FROM search_history ORDER BY created_at DESC LIMIT ?',
      [limit],
    );
    return result.rows.map(row => ({
      id: String(row.id),
      query: String(row.query),
      createdAt: Number(row.created_at),
    }));
  }

  async add(query: string): Promise<void> {
    const cleaned = query.trim();
    if (!cleaned) return;
    await this.database.execute('DELETE FROM search_history WHERE LOWER(query) = LOWER(?)', [cleaned]);
    await this.database.execute(
      'INSERT OR REPLACE INTO search_history (id, query, created_at) VALUES (?, ?, ?)',
      [makeId('sh'), cleaned, Date.now()],
    );
    await this.database.execute(
      `DELETE FROM search_history WHERE id NOT IN (
        SELECT id FROM search_history ORDER BY created_at DESC LIMIT 30
      )`,
    );
  }

  async remove(id: string): Promise<void> {
    await this.database.execute('DELETE FROM search_history WHERE id = ?', [id]);
  }

  async clear(): Promise<void> {
    await this.database.execute('DELETE FROM search_history');
  }
}
