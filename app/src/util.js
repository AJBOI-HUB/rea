// AJ NOUN CBT INTELLIGENCE — shared utilities (no third-party deps)
import crypto from 'node:crypto';

export const uuid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);

export function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function timingSafeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

// ---------- password hashing: scrypt with per-user salt ----------
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$${salt}$${hash}`;
}
export function verifyPassword(password, stored) {
  try {
    const [scheme, salt, hash] = String(stored).split('$');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const test = crypto.scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
    return timingSafeEqual(test, hash);
  } catch {
    return false;
  }
}

// ---------- validation ----------
export function isEmail(v) {
  return typeof v === 'string' && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
}
export function passwordProblem(v) {
  if (typeof v !== 'string' || v.length < 8) return 'Password must be at least 8 characters.';
  if (v.length > 128) return 'Password is too long.';
  if (!/[a-zA-Z]/.test(v) || !/[0-9]/.test(v)) return 'Password must include letters and numbers.';
  return null;
}
export function str(v, max = 300) {
  if (v === undefined || v === null) return '';
  return String(v).trim().slice(0, max);
}
export function intIn(v, min, max, dflt) {
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, n));
}
export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function normText(s) {
  return String(s ?? '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
export function sentenceSplit(text) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
export function clampPercent(n) {
  return Math.max(0, Math.min(100, Math.round(n * 10) / 10));
}

// ---------- in-memory sliding-window rate limiter ----------
const buckets = new Map();
export function rateLimit(key, limit, windowMs) {
  const t = Date.now();
  let arr = buckets.get(key);
  if (!arr) { arr = []; buckets.set(key, arr); }
  while (arr.length && t - arr[0] > windowMs) arr.shift();
  if (arr.length >= limit) return { ok: false, retryAfter: Math.ceil((arr[0] + windowMs - t) / 1000) };
  arr.push(t);
  if (buckets.size > 5000) { // opportunistic cleanup
    for (const [k, v] of buckets) { if (!v.length || t - v[v.length - 1] > 3600_000) buckets.delete(k); }
  }
  return { ok: true };
}

// ---------- tiny CORS-free JSON helpers used by the router ----------
export function json(data, status = 200, headers = {}) {
  return { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers }, body: JSON.stringify(data) };
}
export function httpError(status, code, message, extra = {}) {
  return json({ error: code, message, ...extra }, status);
}

export const ALLOWED_UPLOAD_MIME = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

export function fileKindFor(mime, filename) {
  const name = String(filename || '').toLowerCase();
  if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if ((mime || '').startsWith('text/') || name.endsWith('.txt') || name.endsWith('.md')) return 'txt';
  if (mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || name.endsWith('.docx')) return 'docx';
  return null;
}

export function semesterOfDate(d = new Date()) {
  const m = d.getMonth() + 1;
  const y = d.getFullYear();
  return m >= 10 ? `${y}/${y + 1}` : m <= 4 ? `${y - 1}/${y}` : `${y - 1}/${y}`;
}
