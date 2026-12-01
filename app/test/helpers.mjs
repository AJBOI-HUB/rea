// AJ NOUN CBT INTELLIGENCE — QA test suite (node:test, zero test deps)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const PORT = 3100;
export const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = '/tmp/ajcbt-test-data';
export let db; // shared DB handle for test-time fixtures

export async function startServer() {
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const child = spawn('node', ['src/server.js'], {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: { ...process.env, PORT: String(PORT), AJCBT_DATA_DIR: DATA_DIR, AI_API_KEY: '', AJCBT_LIMIT_REG: '500' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; if (process.env.AJCBT_VERBOSE) process.stdout.write('[srv] ' + d); });
  child.stderr.on('data', (d) => { log += d; if (process.env.AJCBT_VERBOSE) process.stderr.write('[srv-err] ' + d); });
  child.on('exit', (code, sig) => { log += `\n[srv exited code=${code} sig=${sig}]`; if (process.env.AJCBT_VERBOSE) console.error('[srv exited]', code, sig); });
  for (let i = 0; i < 50; i++) {
    await sleep(200);
    try {
      const res = await fetch(`${BASE}/public/app.css`);
      if (res.ok) break;
    } catch { /* not up yet */ }
  }
  // IMPORTANT: point THIS process at the same data dir BEFORE importing db.js
  process.env.AJCBT_DATA_DIR = DATA_DIR;
  const { db: dbm } = await import('../src/db.js');
  db = dbm;
  return { child, log };
}

export function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

export class Client {
  constructor(base = BASE) { this.cookies = {}; this.base = base; }
  cookieHeader() {
    return Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ');
  }
  absorb(res) {
    const setCookies = res.headers.getSetCookie?.() || [];
    for (const sc of setCookies) {
      const [pair] = sc.split(';');
      const i = pair.indexOf('=');
      if (i > 0) this.cookies[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
    }
  }
  async req(method, urlPath, { body, formData, headers = {}, expect } = {}) {
    // double-submit CSRF: bootstrap the token cookie with a page GET if we don't have one
    if (['POST', 'PUT', 'DELETE'].includes(method) && !this.cookies.csrf) {
      await this.req('GET', '/');
    }
    const h = { cookie: this.cookieHeader(), ...headers };
    if (!formData) h['content-type'] = 'application/json';
    if (['POST', 'PUT', 'DELETE'].includes(method)) h['x-csrf-token'] = this.cookies.csrf || '';
    const res = await fetch(`${this.base}${urlPath}`, {
      method, headers: h,
      body: formData || (body !== undefined ? JSON.stringify(body) : undefined),
      redirect: 'manual',
    });
    this.absorb(res);
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { data = text; }
    if (expect && res.status !== expect) {
      throw new Error(`${method} ${urlPath} → ${res.status} (expected ${expect}): ${String(text).slice(0, 200)}`);
    }
    return { status: res.status, data, headers: res.headers };
  }
  get(p, opts) { return this.req('GET', p, opts); }
  post(p, body, opts = {}) { return this.req('POST', p, { body, ...opts }); }
  put(p, body) { return this.req('PUT', p, { body }); }
  del(p, body) { return this.req('DELETE', p, { body }); }
}

export async function registerUser(prefix = 'student') {
  const c = new Client();
  const email = `${prefix}-${crypto.randomUUID().slice(0, 8)}@test.ng`;
  const r = await c.post('/api/auth/register', { email, password: 'Passw0rd123', full_name: `${prefix.charAt(0).toUpperCase() + prefix.slice(1)} Tester` }, { expect: 201 });
  return { client: c, email, userId: r.data.user_id, verifyUrl: r.data.verify_url };
}

// Build a minimal but valid PDF with given text lines
export function makePdf(lines) {
  const esc = (s) => s.replace(/([()\\])/g, '\\$1');
  const contentParts = ['BT', '/F1 11 Tf', '72 720 Td', '14 TL'];
  lines.forEach((l, i) => {
    if (i > 0) contentParts.push('T*');
    contentParts.push(`(${esc(l)}) Tj`);
  });
  contentParts.push('ET');
  const content = contentParts.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

export function makeMultipart(fields, files) {
  const boundary = `----ajcbt${crypto.randomBytes(8).toString('hex')}`;
  const parts = [];
  for (const [name, value] of Object.entries(fields || {})) {
    parts.push(`--${boundary}\r\ncontent-disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`);
  }
  for (const f of files || []) {
    parts.push(`--${boundary}\r\ncontent-disposition: form-data; name="${f.field}"; filename="${f.filename}"\r\ncontent-type: ${f.mime}\r\n\r\n`);
  }
  const head = Buffer.from(parts.join(''), 'utf8');
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
  const bufs = [head];
  for (const f of files || []) bufs.push(f.data);
  bufs.push(tail);
  return { body: Buffer.concat(bufs), contentType: `multipart/form-data; boundary=${boundary}` };
}
