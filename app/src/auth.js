// AJ NOUN CBT INTELLIGENCE — authentication, sessions, roles, ownership guards
import { db, audit } from './db.js';
import { uuid, now, randomToken, hashPassword, verifyPassword, isEmail, passwordProblem, str, rateLimit, httpError } from './util.js';
import { parseCookies, setCookie, clientIp, limitOr429, HttpError, err } from './http.js';

const SESSION_TTL_MS = 30 * 24 * 3600 * 1000; // 30 days

export function createSession(ctx, userId) {
  const token = randomToken(32);
  const exp = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, created_at, last_seen, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(token, userId, now(), now(), exp, clientIp(ctx), str(ctx.req.headers['user-agent'], 200));
  setCookie(ctx, 'session', token, { httpOnly: true, sameSite: 'Lax', maxAge: SESSION_TTL_MS / 1000, secure: process.env.AJCBT_SECURE_COOKIES === '1' });
  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now(), userId);
  return token;
}

export function destroySession(ctx) {
  const cookies = parseCookies(ctx);
  if (cookies.session) db.prepare('DELETE FROM sessions WHERE token = ?').run(cookies.session);
  setCookie(ctx, 'session', '', { httpOnly: true, maxAge: 0, sameSite: 'Lax' });
}

export function currentUser(ctx) {
  const cookies = parseCookies(ctx);
  if (!cookies.session) return null;
  const row = db.prepare(`
    SELECT u.*, p.full_name, p.faculty, p.department, p.programme, p.level, p.study_centre, p.matric_no,
           p.avatar_mime, p.target_score, p.daily_target_min, p.text_scale, p.high_contrast
    FROM sessions s JOIN users u ON u.id = s.user_id
    LEFT JOIN user_profiles p ON p.user_id = u.id
    WHERE s.token = ? AND s.expires_at > ? AND u.status = 'active'
  `).get(cookies.session, now());
  if (!row) return null;
  db.prepare('UPDATE sessions SET last_seen = ? WHERE token = ?').run(now(), cookies.session);
  return row;
}

export function requireUser(ctx) {
  const u = currentUser(ctx);
  if (!u) err(401, 'auth_required', 'Please sign in to continue.');
  return u;
}
export function requireRole(...roles) {
  return (ctx) => {
    const u = requireUser(ctx);
    if (!roles.includes(u.role)) err(403, 'forbidden', 'You do not have permission to perform this action.');
    ctx.user = u;
    return u;
  };
}
export const requireAdmin = requireRole('admin', 'superadmin', 'moderator');
export const requireFullAdmin = requireRole('admin', 'superadmin');

// ---------- registration / login ----------
export function registerUser({ email, password, full_name }, ip = '') {
  if (!isEmail(email)) err(400, 'bad_email', 'Enter a valid email address.');
  const pwErr = passwordProblem(password);
  if (pwErr) err(400, 'weak_password', pwErr);
  if (!full_name || String(full_name).trim().length < 2) err(400, 'bad_name', 'Enter your full name.');
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(String(email).trim());
  if (existing) err(409, 'email_taken', 'An account with this email already exists.');
  const id = uuid();
  const token = randomToken(24);
  db.prepare('INSERT INTO users (id, email, password_hash, verify_token, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(id, String(email).trim(), hashPassword(password), token, now());
  db.prepare('INSERT INTO user_profiles (user_id, full_name, updated_at) VALUES (?, ?, ?)').run(id, str(full_name, 120), now());
  audit(id, 'register', email, ip);
  return { id, email, verifyToken: token };
}

export function authenticate(email, password, ip = '') {
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').trim());
  const ok = row && verifyPassword(password, row.password_hash);
  if (!ok) {
    audit(row?.id || null, 'login_failed', String(email || ''), ip);
    err(401, 'bad_credentials', 'Incorrect email or password.');
  }
  if (row.status !== 'active') err(403, 'suspended', 'This account has been suspended. Contact support.');
  audit(row.id, 'login', row.email, ip);
  return row;
}

export function changePassword(userId, currentPw, newPw) {
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(userId);
  if (!row || !verifyPassword(currentPw, row.password_hash)) err(400, 'wrong_password', 'Your current password is incorrect.');
  const pwErr = passwordProblem(newPw);
  if (pwErr) err(400, 'weak_password', pwErr);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPw), userId);
  audit(userId, 'password_changed');
}

export function requestPasswordReset(email, ip = '') {
  const lim = rateLimit(`pwreset:${String(email).toLowerCase()}`, 3, 15 * 60_000);
  if (!lim.ok) return null; // silently ignore to avoid account enumeration
  const row = db.prepare('SELECT id FROM users WHERE email = ?').get(String(email || '').trim());
  if (!row) return null;
  const token = randomToken(24);
  db.prepare('UPDATE users SET reset_token = ?, reset_expires = ? WHERE id = ?')
    .run(token, new Date(Date.now() + 3600_000).toISOString(), row.id);
  audit(row.id, 'password_reset_requested', '', ip);
  return token;
}

export function resetPassword(token, newPw) {
  const row = db.prepare('SELECT id, reset_expires FROM users WHERE reset_token = ?').get(String(token || ''));
  if (!row || !row.reset_expires || row.reset_expires < now()) err(400, 'bad_token', 'This reset link is invalid or has expired.');
  const pwErr = passwordProblem(newPw);
  if (pwErr) err(400, 'weak_password', pwErr);
  db.prepare('UPDATE users SET password_hash = ?, reset_token = NULL, reset_expires = NULL WHERE id = ?').run(hashPassword(newPw), row.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.id); // force re-login everywhere
  audit(row.id, 'password_reset_completed');
}

export function verifyEmail(token) {
  const row = db.prepare('SELECT id FROM users WHERE verify_token = ?').get(String(token || ''));
  if (!row) return false;
  db.prepare('UPDATE users SET email_verified = 1, verify_token = NULL WHERE id = ?').run(row.id);
  audit(row.id, 'email_verified');
  return true;
}
