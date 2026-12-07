/**
 * Fixed-window rate limiter persisted in SQLite.
 *
 * Two independent scopes are used by the API:
 *  - per client IP for unauthenticated endpoints (device registration, peer issuance)
 *  - per device id for peer issuance, so one install cannot churn leases
 */
import { type Db } from "../db.ts";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function hit(
  db: Db,
  key: string,
  limit: number,
  windowSeconds: number,
  now = Date.now(),
): RateLimitResult {
  const windowStart = Math.floor(now / 1000 / windowSeconds) * windowSeconds;
  const row = db
    .prepare("SELECT window_start, count FROM rate_limits WHERE key = ?")
    .get(key) as { window_start: number; count: number } | undefined;

  if (!row || row.window_start !== windowStart) {
    db.prepare(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, count = 1`,
    ).run(key, windowStart);
    return {
      allowed: true,
      remaining: limit - 1,
      retryAfterSeconds: windowSeconds,
    };
  }

  if (row.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: windowStart + windowSeconds - Math.floor(now / 1000),
    };
  }

  db.prepare("UPDATE rate_limits SET count = count + 1 WHERE key = ?").run(key);
  return {
    allowed: true,
    remaining: limit - row.count - 1,
    retryAfterSeconds: 0,
  };
}

export function purge(
  db: Db,
  olderThanSeconds: number,
  now = Date.now(),
): void {
  const cutoff = Math.floor(now / 1000) - olderThanSeconds;
  db.prepare("DELETE FROM rate_limits WHERE window_start < ?").run(cutoff);
}
