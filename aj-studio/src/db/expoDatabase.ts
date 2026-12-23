import { openDatabaseSync } from "expo-sqlite";

import { migrate, type Database } from "./database";

export function openAppDatabase(): Database {
  const native = openDatabaseSync("aj-studio.db");
  const db: Database = {
    exec: (sql) => native.execSync(sql),
    run: (sql, params = []) => void native.runSync(sql, params),
    all: <Row>(sql: string, params: (string | number | null)[] = []) =>
      native.getAllSync<Row>(sql, params),
    transaction: (work) => native.withTransactionSync(work),
  };
  migrate(db);
  return db;
}
