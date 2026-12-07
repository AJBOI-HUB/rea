/**
 * Anonymous device registration.
 *
 * The client sends a random 256-bit bearer token it generated. We store only its SHA-256.
 * A device is required to hold a device id/token to request peers, which lets us rate-limit
 * per install and revoke abusive installs without ever knowing who the user is.
 */
import { type Db, newId, sha256, secretMatches } from "../db.ts";
import { audit } from "./servers.ts";

export interface DeviceRow {
  id: string;
  token_hash: string;
  platform: string;
  app_version: string;
  created_at: string;
  last_seen_at: string;
  revoked_at: string | null;
}

export class DeviceError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "DeviceError";
    this.status = status;
  }
}

export function registerDevice(
  db: Db,
  input: {
    deviceId?: string;
    token: string;
    platform?: string;
    appVersion?: string;
  },
): { deviceId: string; createdAt: string } {
  if (!input.token || input.token.length < 32)
    throw new DeviceError("token too short (min 32 chars)", 400);
  const existing = db
    .prepare("SELECT * FROM devices WHERE token_hash = ?")
    .get(sha256(input.token)) as unknown as DeviceRow | undefined;
  if (existing) {
    if (existing.revoked_at) throw new DeviceError("device revoked", 403);
    db.prepare(
      `UPDATE devices SET last_seen_at = datetime('now'), app_version = ? WHERE id = ?`,
    ).run(input.appVersion ?? existing.app_version, existing.id);
    return { deviceId: existing.id, createdAt: existing.created_at };
  }
  const id = newId("dev", 12);
  db.prepare(
    "INSERT INTO devices (id, token_hash, platform, app_version) VALUES (?,?,?,?)",
  ).run(
    id,
    sha256(input.token),
    input.platform ?? "android",
    input.appVersion ?? "",
  );
  audit(db, `device:${id}`, "device.register", id, input.platform ?? "android");
  return { deviceId: id, createdAt: new Date().toISOString() };
}

export function authenticateDevice(
  db: Db,
  token: string | undefined,
): DeviceRow {
  if (!token) throw new DeviceError("device token required", 401);
  const hash = sha256(token);
  const device = db
    .prepare("SELECT * FROM devices WHERE token_hash = ?")
    .get(hash) as unknown as DeviceRow | undefined;
  if (!device || !secretMatches(token, device.token_hash))
    throw new DeviceError("invalid device token", 401);
  if (device.revoked_at) throw new DeviceError("device revoked", 403);
  db.prepare(
    `UPDATE devices SET last_seen_at = datetime('now') WHERE id = ?`,
  ).run(device.id);
  return device;
}

export function revokeDevice(db: Db, deviceId: string, actor: string): number {
  db.prepare(
    `UPDATE devices SET revoked_at = datetime('now') WHERE id = ?`,
  ).run(deviceId);
  const res = db
    .prepare(
      `UPDATE peers SET revoked_at = datetime('now') WHERE device_id = ? AND released_at IS NULL AND revoked_at IS NULL`,
    )
    .run(deviceId);
  audit(db, actor, "device.revoke", deviceId, `${res.changes} peers revoked`);
  return Number(res.changes);
}

export function listDevices(db: Db, limit = 200): DeviceRow[] {
  return db
    .prepare("SELECT * FROM devices ORDER BY created_at DESC LIMIT ?")
    .all(limit) as unknown as DeviceRow[];
}
