// AJ NOUN CBT INTELLIGENCE — client core: API, CSRF, offline sync, UI kit, page router
const boot = window.__BOOT || {};

// ---------- API helper (adds CSRF, parses errors, retries idempotent GETs) ----------
export async function api(path, { method = 'GET', body, formData, silent } = {}) {
  const headers = {};
  if (!formData) headers['content-type'] = 'application/json';
  headers['x-csrf-token'] = getCookie('csrf') || '';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(path, {
        method,
        headers,
        credentials: 'same-origin',
        body: formData || (body !== undefined ? JSON.stringify(body) : undefined),
      });
      let data = {};
      try { data = await res.json(); } catch { /* empty body */ }
      if (!res.ok) {
        const e = new Error(data.message || `Request failed (${res.status})`);
        e.code = data.error; e.status = res.status; e.data = data;
        throw e;
      }
      return data;
    } catch (e) {
      if (e.status) throw e;            // server responded with an error — surface it
      if (attempt === 0 && method === 'GET') continue; // one retry for transient network drops
      e.offline = true;
      throw e;
    }
  }
}
function getCookie(name) {
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : '';
}

// ---------- tiny UI kit ----------
export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function toast(msg, kind = '') {
  const box = $('#toasts');
  if (!box) return;
  const t = el(`<div class="toast ${kind}">${escapeHtml(msg)}</div>`);
  box.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, kind === 'err' ? 6000 : 3200);
}
export function confirmDialog({ title = 'Are you sure?', body = '', okLabel = 'Confirm', danger = false } = {}) {
  return new Promise((resolve) => {
    const m = $('#modal');
    m.innerHTML = '';
    const card = el(`<div class="card pad"><h3>${escapeHtml(title)}</h3><p class="muted">${body}</p>
      <div class="btn-row" style="justify-content:flex-end;margin-top:14px">
        <button class="btn ghost" data-x="no">Cancel</button>
        <button class="btn ${danger ? 'danger' : ''}" data-x="ok">${escapeHtml(okLabel)}</button>
      </div></div>`);
    m.appendChild(card);
    m.classList.remove('hidden');
    card.querySelector('[data-x="no"]').onclick = () => { m.classList.add('hidden'); resolve(false); };
    card.querySelector('[data-x="ok"]').onclick = () => { m.classList.add('hidden'); resolve(true); };
    m.onclick = (ev) => { if (ev.target === m) { m.classList.add('hidden'); resolve(false); } };
  });
}
export function openModal(contentHtml) {
  const m = $('#modal');
  m.innerHTML = '';
  m.appendChild(el(contentHtml));
  m.classList.remove('hidden');
  m.onclick = (ev) => { if (ev.target === m) closeModal(); };
  return m;
}
export function closeModal() { $('#modal').classList.add('hidden'); }
export function spinner(label = 'Loading…') {
  return `<div class="empty"><span class="spinner"></span><p class="muted small">${escapeHtml(label)}</p></div>`;
}
export function emptyState(icon, title, sub, actionHtml = '') {
  return `<div class="empty"><div class="big">${icon}</div><h3>${escapeHtml(title)}</h3><p class="small">${escapeHtml(sub)}</p>${actionHtml}</div>`;
}
export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function scoreClass(p) { return p >= 70 ? 'score-hi' : p >= 50 ? 'score-mid' : 'score-lo'; }
export function fmtSecs(s) {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + ':' + String(sec).padStart(2, '0');
}
export function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
export function renderMarkdownish(text) {
  let html = escapeHtml(text);
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/^&gt; ?(.+)$/gm, '<blockquote>$1</blockquote>');
  return html;
}
export function pct(p) { return `${Math.round(p * 10) / 10}%`; }

// ---------- navigation / drawer / sheet / notifications / logout ----------
function initChrome() {
  const drawer = $('#drawer'), scrim = $('#scrim'), menuBtn = $('#menuBtn');
  const closeDrawer = () => { drawer?.classList.remove('open'); scrim?.classList.add('hidden'); menuBtn?.setAttribute('aria-expanded', 'false'); };
  menuBtn?.addEventListener('click', () => {
    const open = drawer.classList.toggle('open');
    scrim.classList.toggle('hidden', !open);
    menuBtn.setAttribute('aria-expanded', String(open));
  });
  scrim?.addEventListener('click', closeDrawer);
  const sheet = $('#sheet');
  $('#moreBtn')?.addEventListener('click', () => sheet.classList.remove('hidden'));
  $('#sheetClose')?.addEventListener('click', () => sheet.classList.add('hidden'));
  $('#logoutBtn')?.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Sign out?', okLabel: 'Sign out' }))) return;
    await api('/api/auth/logout', { method: 'POST' });
    location.href = '/';
  });
  // notifications
  const notifBtn = $('#notifBtn');
  if (notifBtn) {
    api('/api/notifications').then(({ notifications }) => {
      const unread = notifications.filter((n) => !n.read).length;
      if (unread > 0) $('#notifDot').classList.remove('hidden');
      notifBtn.addEventListener('click', () => {
        const list = notifications.length ? notifications.map((n) => `
          <div class="list-item"><div><strong>${escapeHtml(n.title)}</strong>
          <div class="muted small">${escapeHtml(n.body)}</div>
          <div class="muted small">${fmtDate(n.created_at)}</div></div></div>`).join('')
          : emptyState('🔔', 'No notifications yet', 'Processing updates and exam results will appear here.');
        openModal(`<div class="card pad"><h3>Notifications</h3>${list}</div>`);
        if (unread) api('/api/notifications/read', { method: 'POST', body: {} }).catch(() => {});
        $('#notifDot').classList.add('hidden');
      });
    }).catch(() => {});
  }
  // apply accessibility prefs from /api/me (server-side persisted)
  if (boot.user) {
    api('/api/me').then(({ user }) => {
      if (user.text_scale && user.text_scale !== 'normal') document.body.classList.add(`ts-${user.text_scale}`);
      if (user.high_contrast) document.body.classList.add('hc');
    }).catch(() => {});
  }
  // offline indicator
  const bar = el('<div class="offline-bar hidden" role="status">⚠ You are offline — exam answers are saved on this device and will sync automatically.</div>');
  document.body.appendChild(bar);
  const update = () => bar.classList.toggle('hidden', navigator.onLine);
  window.addEventListener('online', () => { update(); flushQueue(); });
  window.addEventListener('offline', update);
  update();
  // PWA
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

// ---------- offline exam answer queue ----------
const QKEY = 'ajcbt.answerQueue';
export function queueAnswer(examId, item) {
  const q = JSON.parse(localStorage.getItem(QKEY) || '[]');
  q.push({ examId, item, at: Date.now() });
  localStorage.setItem(QKEY, JSON.stringify(q.slice(-300)));
}
export async function flushQueue() {
  const q = JSON.parse(localStorage.getItem(QKEY) || '[]');
  if (!q.length) return;
  const byExam = new Map();
  for (const { examId, item } of q) {
    if (!byExam.has(examId)) byExam.set(examId, []);
    byExam.get(examId).push(item);
  }
  const rest = [];
  for (const [examId, answers] of byExam) {
    try { await api(`/api/exams/${examId}/sync`, { method: 'POST', body: { answers } }); }
    catch { rest.push(...answers.map((item) => ({ examId, item, at: Date.now() }))); }
  }
  localStorage.setItem(QKEY, JSON.stringify(rest));
}

// ---------- page router ----------
async function bootPage() {
  initChrome();
  const root = document.querySelector('.page-root');
  if (!root || !boot.page) return;
  const page = boot.page;
  const id = boot.pageId;
  try {
    const mod = await import(`/public/pages/${page}.js`);
    await mod.default(root, id);
  } catch (e) {
    if (String(e.message || '').includes('Failed to fetch dynamically imported module')) {
      // cache-miss after a deploy — reload once
      location.reload();
      return;
    }
    console.error(e);
    root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'This page failed to load', (e && e.message) || 'Unknown error', '<a class="btn" href="/dashboard">Back to dashboard</a>')}</div></section>`;
  }
  if (boot.page !== 'cbt-run') flushQueue().catch(() => {});
}
bootPage();
