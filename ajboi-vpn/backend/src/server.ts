/**
 * AJBOI control-plane entry point.
 *
 * Run:  node --experimental-strip-types src/server.ts
 * Env:  see .env.example
 */
import { loadConfig } from "./config.ts";
import { openDatabase } from "./db.ts";
import { buildApp } from "./app.ts";
import { expireLeases } from "./services/peers.ts";
import { markStaleServersOffline } from "./services/servers.ts";
import { purgeExpiredSessions } from "./services/auth.ts";
import { purge as purgeRateLimits } from "./services/ratelimit.ts";
import fs from "node:fs";
import path from "node:path";

const config = loadConfig();

if (config.databasePath !== ":memory:") {
  fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });
}

const db = openDatabase(config.databasePath);
const app = await buildApp({
  db,
  production: config.env === "production",
  secureCookies: config.env === "production",
  logger: true,
});

// Housekeeping: expire leases, age out health state, purge stale sessions/rate limits.
const sweeper = setInterval(() => {
  try {
    expireLeases(db);
    markStaleServersOffline(db);
    purgeExpiredSessions(db);
    purgeRateLimits(db, 3600);
  } catch (err) {
    app.log.error(err, "housekeeping failed");
  }
}, 60_000);
sweeper.unref();

const shutdown = async (signal: string) => {
  app.log.info({ signal }, "shutting down");
  clearInterval(sweeper);
  await app.close();
  db.close();
  process.exit(0);
};
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

await app.listen({ host: config.host, port: config.port });
app.log.info(
  { env: config.env, baseUrl: config.publicBaseUrl },
  "AJBOI control plane ready",
);
