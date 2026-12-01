// AJ NOUN CBT INTELLIGENCE — HTTP server entry + server-rendered pages
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Router, serveStatic, parseCookies, ensureCsrfCookie, csrfGuard } from './http.js';
import { currentUser } from './auth.js';
import { registerApiRoutes } from './api-core.js';
import { registerLearnRoutes } from './api-learn.js';
import { db, audit, getSetting, backupDatabase, BACKUP_DIR } from './db.js';
import { escapeHtml, json } from './util.js';
import { renderLayout } from './views.js';
import { aiConfig } from './ai.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const PORT = Number(process.env.PORT || 3000);
const router = new Router();

registerApiRoutes(router);
registerLearnRoutes(router);
router.use(async (ctx) => {
  ensureCsrfCookie(ctx);
  const u = currentUser(ctx);
  ctx.user = u;
  csrfGuard(ctx); // blocks state-changing requests without matching CSRF token
});
router.use(serveStatic(PUBLIC_DIR, '/public'));

// ------------------------------------------------------------ pages
function page(ctx, title, active, bodyHtml, opts = {}) {
  const u = ctx.user;
  return {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
    body: renderLayout({ title, active, user: u ? { name: u.full_name || u.email, role: u.role, avatar: u.avatar_mime ? `/api/profile/avatar/${u.id}` : null, verified: !!u.email_verified, plan: u.plan } : null, csrf: parseCookies(ctx).csrf || '', ai: aiConfig().enabled, body: bodyHtml, ...opts }),
  };
}

const STATIC_PAGES = {
  '/': { title: 'AJ NOUN CBT INTELLIGENCE', page: 'landing', public: true },
  '/login': { title: 'Sign in', page: 'auth-login', public: true },
  '/register': { title: 'Create account', page: 'auth-register', public: true },
  '/forgot': { title: 'Reset password', page: 'auth-forgot', public: true },
  '/reset': { title: 'Set new password', page: 'auth-reset', public: true },
  '/verify': { title: 'Verify email', page: 'auth-verify', public: true },
  '/dashboard': { title: 'Dashboard', page: 'dashboard' },
  '/courses': { title: 'Course Library', page: 'courses' },
  '/upload': { title: 'Upload Materials', page: 'upload' },
  '/generate': { title: 'AI Question Generator', page: 'generate' },
  '/cbt': { title: 'Start CBT', page: 'cbt-start' },
  '/history': { title: 'Exam History', page: 'history' },
  '/tutor': { title: 'AI Tutor', page: 'tutor' },
  '/flashcards': { title: 'Flashcards', page: 'flashcards' },
  '/mistakes': { title: 'Mistake Bank', page: 'mistakes' },
  '/analytics': { title: 'Performance Analytics', page: 'analytics' },
  '/planner': { title: 'Study Planner', page: 'planner' },
  '/past-questions': { title: 'Past Questions', page: 'past-questions' },
  '/insights': { title: 'Exam Insights', page: 'insights' },
  '/settings': { title: 'Settings', page: 'settings' },
  '/upgrade': { title: 'Upgrade', page: 'upgrade' },
  '/admin': { title: 'Admin Dashboard', page: 'admin', role: ['admin', 'superadmin', 'moderator'] },
};

for (const [route, meta] of Object.entries(STATIC_PAGES)) {
  router.get(route, async (ctx) => {
    if (!meta.public && !ctx.user) return { redirect: `/login?next=${encodeURIComponent(route)}` };
    if (meta.role && (!ctx.user || !meta.role.includes(ctx.user.role))) return page(ctx, 'Forbidden', null, `<section class="card pad"><h1>403 — Administrators only</h1><p class="muted">This area is restricted to platform administrators.</p><a class="btn" href="/dashboard">Back to dashboard</a></section>`);
    return page(ctx, meta.title, meta.active || route, `<div class="page-root" data-page="${meta.page}"></div>`);
  });
}
// dynamic exam runner + result pages
router.get('/cbt/:id', async (ctx) => {
  if (!ctx.user) return { redirect: '/login' };
  return page(ctx, 'CBT in progress', '/cbt', `<div class="page-root" data-page="cbt-run" data-id="${escapeHtml(ctx.params.id)}"></div>`, { chrome: 'exam' });
});
router.get('/results/:id', async (ctx) => {
  if (!ctx.user) return { redirect: '/login' };
  return page(ctx, 'Examination result', '/history', `<div class="page-root" data-page="result" data-id="${escapeHtml(ctx.params.id)}"></div>`);
});
router.get('/flashcards/:id', async (ctx) => {
  if (!ctx.user) return { redirect: '/login' };
  return page(ctx, 'Study deck', '/flashcards', `<div class="page-root" data-page="flashcards-study" data-id="${escapeHtml(ctx.params.id)}"></div>`);
});
router.get('/courses/:id', async (ctx) => {
  if (!ctx.user) return { redirect: '/login' };
  return page(ctx, 'Course', '/courses', `<div class="page-root" data-page="course-detail" data-id="${escapeHtml(ctx.params.id)}"></div>`);
});

router.get('/manifest.webmanifest', async (ctx) => {
  const base = publicOrigin(ctx);
  return json({
    name: 'AJ NOUN CBT INTELLIGENCE',
    short_name: 'AJ CBT',
    description: 'AI-powered CBT practice and learning platform for NOUN students. Independent study tool — not affiliated with NOUN.',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#0b1220',
    theme_color: '#0b1220',
    icons: [{ src: `${base}/public/icon.svg`, sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  }, 200, { 'cache-control': 'public, max-age=3600' });
});
router.get('/sw.js', async (ctx) => {
  const src = await fs.readFile(path.join(PUBLIC_DIR, 'sw.js')).catch(() => '');
  ctx.res.writeHead(200, { 'content-type': 'text/javascript', 'service-worker-allowed': '/', 'cache-control': 'no-cache' });
  ctx.res.end(src);
  return { raw: true };
});

function publicOrigin(ctx) {
  const proto = ctx.req.headers['x-forwarded-proto'] || 'http';
  const host = ctx.req.headers['x-forwarded-host'] || ctx.req.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

// ------------------------------------------------------------ 404 + security headers
process.on('uncaughtException', (e) => { console.error('[uncaught]', e); });
process.on('unhandledRejection', (e) => { console.error('[unhandledRejection]', e); });

const server = http.createServer(async (req, res) => {
  res.setHeader('x-frame-options', 'DENY');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'same-origin');
  res.setHeader('permissions-policy', 'camera=(), microphone=(), geolocation=()');
  if (process.env.AJCBT_SECURE_COOKIES === '1') res.setHeader('strict-transport-security', 'max-age=31536000');
  const csp = [
    "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:",
    "connect-src 'self'", "font-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; ');
  res.setHeader('content-security-policy', csp);
  const ok = await router.handle(req, res);
  if (!ok) {
    const isApi = req.url.startsWith('/api/');
    res.writeHead(isApi ? 404 : 200, { 'content-type': isApi ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8' });
    if (isApi) res.end(JSON.stringify({ error: 'not_found', message: 'Endpoint not found.' }));
    else {
      res.end(renderLayout({ title: 'Page not found', active: null, user: null, csrf: '', body: `<section class="card pad center"><h1>404</h1><p class="muted">That page does not exist.</p><a class="btn" href="/dashboard">Go home</a></section>` }));
    }
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`AJ NOUN CBT INTELLIGENCE listening on 0.0.0.0:${PORT}`);
  console.log(`AI provider: ${aiConfig().enabled ? `${aiConfig().provider} (${aiConfig().model})` : 'not configured — offline generators active'}`);
  // Daily database backup while the server runs (14 kept)
  setInterval(() => {
    try { const f = backupDatabase('daily'); console.log(`[backup] ${f}`); pruneOldBackups(); } catch (e) { console.error('[backup]', e.message); }
  }, 24 * 3600_000);
});

function pruneOldBackups() {
  try {
    const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.startsWith('ajcbt-daily-')).sort();
    while (files.length > 14) fs.rmSync(path.join(BACKUP_DIR, files.shift()), { force: true });
  } catch { /* ignore */ }
}
