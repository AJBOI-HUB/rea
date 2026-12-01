// AJ NOUN CBT INTELLIGENCE — minimal HTTP framework (router, multipart, cookies, CSRF, static)
import { json, httpError, rateLimit, MAX_UPLOAD_BYTES, randomToken } from './util.js';

export class Router {
  constructor() { this.routes = []; this.middlewares = []; }
  use(fn) { this.middlewares.push(fn); return this; }
  add(method, pattern, ...handlers) {
    const keys = [];
    const regex = new RegExp(
      '^' + pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$'
    );
    this.routes.push({ method, regex, keys, handlers });
    return this;
  }
  get(p, ...h) { return this.add('GET', p, ...h); }
  post(p, ...h) { return this.add('POST', p, ...h); }
  put(p, ...h) { return this.add('PUT', p, ...h); }
  delete(p, ...h) { return this.add('DELETE', p, ...h); }

  async handle(req, res) {
    const u = new URL(req.url, 'http://x');
    const pathname = decodeURIComponent(u.pathname);
    for (const r of this.routes) {
      if (r.method !== req.method) continue;
      const m = r.regex.exec(pathname);
      if (!m) continue;
      const params = {};
      r.keys.forEach((k, i) => { params[k] = m[i + 1]; });
      const ctx = { req, res, params, query: u.searchParams, method: req.method, path: pathname };
      try {
        for (const mw of this.middlewares) await mw(ctx);
        let out;
        for (const h of r.handlers) {
          out = await h(ctx);
          if (out) break;
        }
        if (out && out.raw) return true; // handler already wrote the response
        if (!out) out = json({ ok: true });
        if (out.redirect) { res.writeHead(302, { location: out.redirect }); res.end(); return; }
        res.writeHead(out.status || 200, { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(out.headers || {}) });
        res.end(out.body);
      } catch (e) {
        const status = e.status || 500;
        if (status >= 500) console.error('[http]', req.method, pathname, e);
        const body = e.status ? json({ error: e.code || 'error', message: e.message, ...e.extra }, status)
          : json({ error: 'server_error', message: 'Unexpected server error.' }, 500);
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(body.body);
      }
      return true;
    }
    return false;
  }
}

export class HttpError extends Error {
  constructor(status, code, message, extra = {}) { super(message); this.status = status; this.code = code; this.extra = extra; }
}
export const err = (status, code, message, extra = {}) => { throw new HttpError(status, code, message, extra); };

export function readBody(ctx, { maxJson = 1_000_000 } = {}) {
  const ct = String(ctx.req.headers['content-type'] || '');
  if (ct.includes('multipart/form-data')) return readMultipart(ctx);
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    ctx.req.on('data', (c) => {
      size += c.length;
      if (size > maxJson) { reject(new HttpError(413, 'payload_too_large', 'Request body too large.')); ctx.req.destroy(); return; }
      chunks.push(c);
    });
    ctx.req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch { reject(new HttpError(400, 'bad_json', 'Request body must be valid JSON.')); }
    });
    ctx.req.on('error', reject);
  });
}

// Minimal multipart/form-data parser (fields + single/multiple files)
export async function readMultipart(ctx, { maxFiles = 6 } = {}) {
  const ct = String(ctx.req.headers['content-type'] || '');
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(ct);
  if (!m) throw new HttpError(400, 'bad_multipart', 'Missing multipart boundary.');
  const boundary = Buffer.from('--' + (m[1] || m[2]).trim());
  const body = await new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    ctx.req.on('data', (c) => {
      size += c.length;
      if (size > MAX_UPLOAD_BYTES * (maxFiles / 2 + 1)) { reject(new HttpError(413, 'payload_too_large', 'Upload too large.')); ctx.req.destroy(); return; }
      chunks.push(c);
    });
    ctx.req.on('end', () => resolve(Buffer.concat(chunks)));
    ctx.req.on('error', reject);
  });
  const fields = {}; const files = [];
  let pos = body.indexOf(boundary);
  while (pos !== -1 && files.length <= maxFiles) {
    let start = pos + boundary.length;
    if (body[start] === 0x0d && body[start + 1] === 0x0a) start += 2;
    if (body.slice(start, start + 2).toString() === '--') break;
    const next = body.indexOf(boundary, start);
    if (next === -1) break;
    const part = body.slice(start, next);
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd !== -1) {
      const headerText = part.slice(0, headerEnd).toString('utf8');
      const data = part.slice(headerEnd + 4, part.length - 2); // strip trailing CRLF
      const nameM = /name="([^"]*)"/i.exec(headerText);
      const fileM = /filename="([^"]*)"/i.exec(headerText);
      const ctM = /content-type:\s*([^\r\n]+)/i.exec(headerText);
      if (nameM) {
        if (fileM && fileM[1]) {
          files.push({ field: nameM[1], filename: fileM[1].replace(/[\\/]/g, '_').slice(0, 200) || 'upload.bin', mime: (ctM ? ctM[1].trim().toLowerCase() : 'application/octet-stream'), data });
        } else {
          fields[nameM[1]] = data.toString('utf8');
        }
      }
    }
    pos = next;
  }
  return { fields, files };
}

export function parseCookies(ctx) {
  const out = {};
  const raw = ctx.req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
export function setCookie(ctx, name, value, opts = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${opts.path || '/'}`, `SameSite=${opts.sameSite || 'Lax'}`];
  if (opts.httpOnly !== false) parts.push('HttpOnly');
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${opts.maxAge}`);
  if (opts.secure) parts.push('Secure');
  const prev = ctx.res.getHeader('set-cookie');
  const arr = prev ? (Array.isArray(prev) ? prev : [prev]) : [];
  arr.push(parts.join('; '));
  ctx.res.setHeader('set-cookie', arr);
}

// Double-submit CSRF: cookie `csrf` must match header/body `csrf_token` on state-changing requests.
export function csrfGuard(ctx) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(ctx.method)) return;
  const cookies = parseCookies(ctx);
  const token = ctx.req.headers['x-csrf-token'] || ctx.body?.csrf_token || '';
  if (!cookies.csrf || !token || cookies.csrf !== token) {
    throw new HttpError(403, 'csrf_failed', 'Invalid or missing CSRF token. Reload the page and try again.');
  }
}
export function ensureCsrfCookie(ctx) {
  const cookies = parseCookies(ctx);
  if (!cookies.csrf) {
    setCookie(ctx, 'csrf', randomToken(20), { httpOnly: false, maxAge: 60 * 60 * 24 * 30, sameSite: 'Lax' });
  }
}

export function clientIp(ctx) {
  return String(ctx.req.headers['x-forwarded-for'] || '').split(',')[0].trim() || ctx.req.socket.remoteAddress || '';
}

export function limitOr429(ctx, key, limit, windowMs) {
  const r = rateLimit(key, limit, windowMs);
  if (!r.ok) throw new HttpError(429, 'rate_limited', `Too many requests. Try again in ${r.retryAfter}s.`);
}

export function serveStatic(rootDir, urlPrefix) {
  return async (ctx) => {
    const rel = ctx.path.slice(urlPrefix.length).replace(/\.\./g, '').replace(/^\/+/, '');
    if (!rel) return false;
    const file = pathJoin(rootDir, rel);
    const data = await fsRead(file);
    if (!data) return false;
    const types = { '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.html': 'text/html' };
    const ext = file.slice(file.lastIndexOf('.')).toLowerCase();
    ctx.res.writeHead(200, {
      'content-type': types[ext] || 'application/octet-stream',
      'cache-control': 'public, max-age=86400',
      'x-content-type-options': 'nosniff',
    });
    ctx.res.end(data);
    return true;
  };
}
import fs from 'node:fs/promises';
function pathJoin(a, b) { return a.replace(/\/+$/, '') + '/' + b; }
async function fsRead(file) {
  try { return await fs.readFile(file); } catch { return null; }
}
