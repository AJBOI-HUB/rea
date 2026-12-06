import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/**
 * Framework-free crypto core for admin authentication.
 * Split from auth.ts (which uses next/headers) so it can be unit-tested
 * in plain Node and reused by CLI scripts.
 */

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}

export function signPayload(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export function createSessionTokenWithSecret(username: string, secret: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ u: username, exp: now + SESSION_TTL_SECONDS * 1000 })).toString(
    "base64url",
  );
  return `${payload}.${signPayload(payload, secret)}`;
}

export function verifySessionTokenWithSecret(token: string | undefined | null, secret: string, now = Date.now()): string | null {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const payload = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  const a = Buffer.from(signature);
  const b = Buffer.from(signPayload(payload, secret));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      u?: string;
      exp?: number;
    };
    if (!data.u || typeof data.exp !== "number" || data.exp < now) return null;
    return data.u;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Login rate limiting (in-memory; resets on process restart)
// ---------------------------------------------------------------------------

const MAX_FAILURES = 5;
const LOCK_MS = 10 * 60 * 1000;
const failures = new Map<string, { count: number; lockedUntil: number }>();

export function isLoginLocked(key: string): number {
  const entry = failures.get(key);
  if (!entry) return 0;
  if (entry.lockedUntil > Date.now()) return Math.ceil((entry.lockedUntil - Date.now()) / 1000);
  if (entry.lockedUntil !== 0 && entry.lockedUntil <= Date.now()) {
    failures.delete(key);
    return 0;
  }
  return 0;
}

export function recordLoginFailure(key: string, now = Date.now()): void {
  const entry = failures.get(key) ?? { count: 0, lockedUntil: 0 };
  entry.count += 1;
  if (entry.count >= MAX_FAILURES) {
    entry.lockedUntil = now + LOCK_MS;
    entry.count = 0;
  }
  failures.set(key, entry);
}

export function clearLoginFailures(key: string): void {
  failures.delete(key);
}
