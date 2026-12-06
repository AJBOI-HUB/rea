import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { readJson, writeJson } from "./store";
import {
  createSessionTokenWithSecret,
  hashPassword,
  verifySessionTokenWithSecret,
  verifyPassword as verifyPasswordCore,
  SESSION_TTL_SECONDS,
} from "./auth-core";

/**
 * Server-side admin authentication:
 * - Passwords hashed with scrypt (salt stored alongside the hash).
 * - Stateless HMAC-signed session cookie (httpOnly, SameSite).
 * - Every admin API route MUST call `requireAdmin()` before touching data.
 */

const SESSION_COOKIE = "aj_admin_session";

export { SESSION_TTL_SECONDS } from "./auth-core";
export {
  hashPassword,
  verifyPassword,
  signPayload,
  isLoginLocked,
  recordLoginFailure,
  clearLoginFailures,
} from "./auth-core";

export async function verifyPasswordAsync(password: string, stored: string): Promise<boolean> {
  return verifyPasswordCore(password, stored);
}

interface AdminRecord {
  username: string;
  passwordHash: string; // "salt:hash" hex
  createdAt: string;
}

interface AuthFile {
  secret?: string;
  admin?: AdminRecord;
}

const AUTH_FILE = "auth.json";

async function readAuthFile(): Promise<AuthFile> {
  return readJson<AuthFile>(AUTH_FILE, {});
}

async function writeAuthFile(auth: AuthFile): Promise<void> {
  await writeJson(AUTH_FILE, auth);
}

async function getSessionSecret(): Promise<string> {
  const auth = await readAuthFile();
  if (auth.secret) return auth.secret;
  if (process.env.AUTH_SECRET && process.env.AUTH_SECRET.trim().length >= 32) {
    return process.env.AUTH_SECRET.trim();
  }
  const secret = randomBytes(32).toString("hex");
  await writeAuthFile({ ...auth, secret });
  return secret;
}

export async function getAdmin(): Promise<AdminRecord | null> {
  await ensureAdminFromEnv();
  const auth = await readAuthFile();
  return auth.admin ?? null;
}

export async function adminExists(): Promise<boolean> {
  const auth = await readAuthFile();
  return Boolean(auth.admin) ||
    Boolean(process.env.ADMIN_USERNAME?.trim() && process.env.ADMIN_PASSWORD?.trim());
}

/**
 * Optional bootstrap: if ADMIN_USERNAME + ADMIN_PASSWORD env vars are set and
 * no admin account exists yet, create it on first use (documented in .env.example).
 */
export async function ensureAdminFromEnv(): Promise<void> {
  const auth = await readAuthFile();
  if (auth.admin) return;
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!username || !password || password.length < 8) return;
  await writeAuthFile({
    ...auth,
    admin: { username, passwordHash: hashPassword(password), createdAt: new Date().toISOString() },
  });
}

export async function createAdmin(username: string, password: string): Promise<AdminRecord> {
  const auth = await readAuthFile();
  if (auth.admin) throw new Error("Admin account already exists");
  const admin: AdminRecord = {
    username,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };
  await writeAuthFile({ ...auth, admin });
  return admin;
}

export async function createSessionToken(username: string): Promise<string> {
  return createSessionTokenWithSecret(username, await getSessionSecret());
}

export async function verifySessionToken(token: string | undefined | null): Promise<string | null> {
  return verifySessionTokenWithSecret(token, await getSessionSecret());
}

export async function setSessionCookie(username: string): Promise<void> {
  const store = await cookies();
  const token = await createSessionToken(username);
  const secure = process.env.NODE_ENV === "production" && process.env.FORCE_INSECURE_COOKIE !== "1";
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}

/** Returns the admin username when a valid session cookie is present. */
export async function getAdminSession(): Promise<string | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}
