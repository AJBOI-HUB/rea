/**
 * Admin authentication for the dashboard.
 *
 * - Passwords: scrypt with per-user salt (see crypto.ts).
 * - Sessions: random 256-bit token, stored as SHA-256, sent in an HttpOnly, SameSite=Strict,
 *   Secure cookie. A separate CSRF token must accompany every state-changing request.
 * - Roles: owner (everything), operator (manage servers/peers), readonly (view only).
 */
import { type Db, newId, newToken, sha256, secretMatches } from "../db.ts";
import { hashPassword, verifyPassword } from "../crypto.ts";
import { audit } from "./servers.ts";

export type Role = "owner" | "operator" | "readonly";

export interface AdminRow {
  id: string;
  email: string;
  password_hash: string;
  role: Role;
  created_at: string;
  last_login_at: string | null;
  disabled_at: string | null;
}

export interface SessionRow {
  id: string;
  admin_id: string;
  csrf_token: string;
  expires_at: string;
}

export interface AuthContext {
  admin: Pick<AdminRow, "id" | "email" | "role">;
  session: SessionRow;
}

/**
 * A real scrypt hash of a value nobody knows, generated with the production parameters.
 * Only used to equalise timing for unknown accounts; never a valid login.
 */
const DUMMY_HASH =
  "scrypt$32768$8$1$bgU1dYppfrB16eZ4bbapCQ==$9KZEdymhIuxoiKJMDH26ImjnSmnFvSK8AkvSSTkM0DTXg8eoT0ekw4xZSaWnIqhWlmuur9CZ7YsLJqpO7oM/Lw==";

export class AuthError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

export async function createAdmin(
  db: Db,
  input: { email: string; password: string; role?: Role },
  actor = "bootstrap",
): Promise<AdminRow> {
  const email = input.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    throw new AuthError("valid email required", 400);
  const role = input.role ?? "operator";
  if (!["owner", "operator", "readonly"].includes(role))
    throw new AuthError("invalid role", 400);
  const hash = await hashPassword(input.password);
  const id = newId("adm", 8);
  db.prepare(
    "INSERT INTO admins (id, email, password_hash, role) VALUES (?,?,?,?)",
  ).run(id, email, hash, role);
  audit(db, actor, "admin.create", id, email);
  return db
    .prepare("SELECT * FROM admins WHERE id = ?")
    .get(id) as unknown as AdminRow;
}

export async function authenticate(
  db: Db,
  email: string,
  password: string,
): Promise<{ sessionToken: string; csrfToken: string; admin: AdminRow }> {
  const admin = db
    .prepare("SELECT * FROM admins WHERE email = ?")
    .get(email.trim().toLowerCase()) as AdminRow | undefined;
  // Uniform failure: an unknown account still runs one full scrypt verification against a
  // dummy hash at the same cost, so response timing does not reveal whether the email exists.
  const ok = await verifyPassword(password, admin?.password_hash ?? DUMMY_HASH);
  if (!admin || !ok || admin.disabled_at)
    throw new AuthError("invalid credentials", 401);

  const sessionToken = newToken(32);
  const csrfToken = newToken(16);
  const expires = new Date(Date.now() + 12 * 3600 * 1000)
    .toISOString()
    .replace("T", " ")
    .slice(0, 19);
  db.prepare(
    `INSERT INTO admin_sessions (id, admin_id, token_hash, csrf_token, expires_at) VALUES (?,?,?,?,?)`,
  ).run(newId("ses", 12), admin.id, sha256(sessionToken), csrfToken, expires);
  db.prepare(
    `UPDATE admins SET last_login_at = datetime('now') WHERE id = ?`,
  ).run(admin.id);
  audit(db, `admin:${admin.id}`, "admin.login", admin.id, admin.email);
  return { sessionToken, csrfToken, admin };
}

export function resolveSession(
  db: Db,
  sessionToken: string | undefined,
): AuthContext | null {
  if (!sessionToken) return null;
  const row = db
    .prepare(
      `SELECT s.*, a.email, a.role, a.disabled_at FROM admin_sessions s
       JOIN admins a ON a.id = s.admin_id
       WHERE s.token_hash = ? AND s.expires_at > datetime('now')`,
    )
    .get(sha256(sessionToken)) as unknown as
    | (SessionRow & { email: string; role: Role; disabled_at: string | null })
    | undefined;
  if (!row || row.disabled_at) return null;
  return {
    admin: { id: row.admin_id, email: row.email, role: row.role },
    session: {
      id: row.id,
      admin_id: row.admin_id,
      csrf_token: row.csrf_token,
      expires_at: row.expires_at,
    },
  };
}

export function destroySession(db: Db, sessionToken: string | undefined): void {
  if (!sessionToken) return;
  db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").run(
    sha256(sessionToken),
  );
}

export function requireRole(
  ctx: AuthContext | null,
  minimum: Role,
): AuthContext {
  if (!ctx) throw new AuthError("authentication required", 401);
  const rank: Record<Role, number> = { readonly: 1, operator: 2, owner: 3 };
  if (rank[ctx.admin.role] < rank[minimum])
    throw new AuthError("insufficient role", 403);
  return ctx;
}

export function csrfValid(
  ctx: AuthContext,
  provided: string | undefined,
): boolean {
  if (!provided) return false;
  return secretMatches(provided, sha256(ctx.session.csrf_token));
}

export function purgeExpiredSessions(db: Db): number {
  const res = db
    .prepare(`DELETE FROM admin_sessions WHERE expires_at <= datetime('now')`)
    .run();
  return Number(res.changes);
}
