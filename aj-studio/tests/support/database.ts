import type { DatabaseSync } from "node:sqlite";

import { migrate, type Database } from "../../src/db/database";

// Jest 29 can't import modules that only exist under the "node:" prefix.
const sqlite = process.getBuiltinModule("node:sqlite") as {
  DatabaseSync: typeof DatabaseSync;
};

/** Runs the app's own SQL and migrations on Node's SQLite. */
export function openTestDatabase(file = ":memory:"): Database & {
  close(): void;
} {
  const raw = new sqlite.DatabaseSync(file);
  const db: Database = {
    exec: (sql) => raw.exec(sql),
    run: (sql, params = []) => {
      raw.prepare(sql).run(...params);
    },
    all: <Row>(sql: string, params: (string | number | null)[] = []) =>
      raw.prepare(sql).all(...params) as Row[],
    transaction: (work) => {
      raw.exec("BEGIN");
      try {
        work();
        raw.exec("COMMIT");
      } catch (error) {
        raw.exec("ROLLBACK");
        throw error;
      }
    },
  };
  migrate(db);
  return { ...db, close: () => raw.close() };
}
