import {open, type OPSQLiteConnection} from '@op-engineering/op-sqlite';

export interface SqlResult {
  rows: Record<string, unknown>[];
  rowsAffected: number;
  insertId?: number;
}

export interface SqlDatabase {
  execute(sql: string, params?: unknown[]): Promise<SqlResult>;
  close(): void;
}

class OpSqliteAdapter implements SqlDatabase {
  constructor(private readonly connection: OPSQLiteConnection) {}

  async execute(sql: string, params: unknown[] = []): Promise<SqlResult> {
    const result = await this.connection.executeAsync(sql, params as never[]);
    const raw = result.rows;
    let rows: Record<string, unknown>[] = [];
    if (raw) {
      if (Array.isArray(raw._array)) {
        rows = raw._array as Record<string, unknown>[];
      } else if (typeof raw.length === 'number') {
        rows = Array.from({length: raw.length}, (_, index) => raw.item(index) as Record<string, unknown>);
      }
    }
    return {
      rows,
      rowsAffected: result.rowsAffected ?? 0,
      insertId: result.insertId,
    };
  }

  close(): void {
    this.connection.close();
  }
}

let instance: SqlDatabase | null = null;
let migrationPromise: Promise<SqlDatabase> | null = null;

export function getDatabase(): SqlDatabase {
  if (!instance) {
    instance = new OpSqliteAdapter(
      open({name: 'ajstudio.db', location: 'default'}),
    );
  }
  return instance;
}

export function setDatabaseForTests(database: SqlDatabase | null): void {
  instance = database;
  migrationPromise = null;
}

export async function getMigratedDatabase(migrate: (db: SqlDatabase) => Promise<void>): Promise<SqlDatabase> {
  if (!migrationPromise) {
    migrationPromise = (async () => {
      const database = getDatabase();
      await migrate(database);
      return database;
    })();
  }
  return migrationPromise;
}
