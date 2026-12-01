// AJ NOUN CBT INTELLIGENCE — server-rendered layout & navigation shell
import { escapeHtml } from './util.js';

const NAV = [
  { href: '/dashboard', label: 'Dashboard', icon: 'home' },
  { href: '/courses', label: 'Courses', icon: 'book' },
  { href: '/upload', label: 'Materials', icon: 'upload' },
  { href: '/generate', label: 'Generate', icon: 'spark' },
  { href: '/cbt', label: 'CBT', icon: 'exam' },
  { href: '/tutor', label: 'AI Tutor', icon: 'chat' },
  { href: '/flashcards', label: 'Flashcards', icon: 'cards' },
  { href: '/mistakes', label: 'Mistakes', icon: 'warn' },
  { href: '/analytics', label: 'Analytics', icon: 'chart' },
  { href: '/planner', label: 'Planner', icon: 'calendar' },
  { href: '/past-questions', label: 'Past Qs', icon: 'archive' },
  { href: '/insights', label: 'Insights', icon: 'bulb' },
  { href: '/history', label: 'History', icon: 'clock' },
  { href: '/settings', label: 'Settings', icon: 'gear' },
];
const BOTTOM = ['/dashboard', '/courses', '/cbt', '/tutor'];

const ICONS = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  book: 'M4 4h9a3 3 0 0 1 3 3v13H7a3 3 0 0 0-3 3V4z M16 7h4v13h-4',
  upload: 'M12 16V5m0 0l-4 4m4-4l4 4M4 19h16',
  spark: 'M12 3l1.7 5.2L19 10l-5.3 1.8L12 17l-1.7-5.2L5 10l5.3-1.8z',
  exam: 'M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h4',
  chat: 'M4 5h16v11H8l-4 4z',
  cards: 'M7 7h10v12H7z M5 4h10v2 M17 5l3 1-3 12',
  warn: 'M12 4l9 16H3z M12 10v4 m0 3v.5',
  chart: 'M4 20V6 M9 20v-8 M14 20V9 M19 20v-5',
  calendar: 'M4 6h16v14H4z M8 3v4 M16 3v4 M4 10h16',
  archive: 'M3 6h18v4H3z M5 10v10h14V10 M9 14h6',
  bulb: 'M9 18h6 M10 21h4 M12 3a6 6 0 0 1 3 11v3H9v-3a6 6 0 0 1 3-11z',
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z M12 8v4l3 2',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M12 3v2 m0 14v2 M3 12h2 m14 0h2 M6 6l1.5 1.5 M16.5 16.5L18 18 M18 6l-1.5 1.5 M7.5 16.5L6 18',
  menu: 'M4 7h16 M4 12h16 M4 17h16',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 3H4z M10 21h4',
};
function icon(name) {
  const d = ICONS[name] || ICONS.home;
  return `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}

export function renderLayout({ title, active, user, csrf, ai, body, chrome }) {
  const examChrome = chrome === 'exam';
  const navLinks = NAV.filter((n) => !['Materials'].includes(n.label) || user);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0b1220">
<meta name="description" content="AJ NOUN CBT INTELLIGENCE — AI-powered CBT practice, question generation and study tools for NOUN students. Independent platform; not affiliated with NOUN.">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/public/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/public/icon.svg">
<title>${escapeHtml(title)} · AJ NOUN CBT INTELLIGENCE</title>
<link rel="stylesheet" href="/public/app.css">
</head>
<body class="${examChrome ? 'exam-chrome' : ''}">
<a class="skip" href="#view">Skip to content</a>
<header class="topbar${examChrome ? ' hidden' : ''}">
  <a class="brand" href="${user ? '/dashboard' : '/'}">
    <span class="brand-mark">AJ</span>
    <span class="brand-name">NOUN CBT <em>INTELLIGENCE</em></span>
  </a>
  <div class="top-actions">
    ${ai === false ? '<span class="pill warn" title="Set AI_API_KEY as an environment variable to enable AI generation">AI offline</span>' : '<span class="pill ok">AI ready</span>'}
    ${user ? `
    <button id="notifBtn" class="icon-btn" aria-label="Notifications" title="Notifications">${icon('bell')}<span id="notifDot" class="dot hidden"></span></button>
    <a class="avatar-btn" href="/settings" aria-label="Settings">${user.avatar ? `<img src="${user.avatar}" alt="">` : `<span>${escapeHtml((user.name || 'U').slice(0, 1).toUpperCase())}</span>`}</a>
    <button id="menuBtn" class="icon-btn" aria-label="Open menu" aria-expanded="false">${icon('menu')}</button>` : `
    <a class="btn ghost sm" href="/login">Sign in</a>
    <a class="btn sm" href="/register">Get started</a>`}
  </div>
</header>
<nav id="drawer" class="drawer${examChrome ? ' hidden' : ''}" aria-label="Main">
  ${user ? navLinks.map((n) => `<a href="${n.href}" class="${active === n.href ? 'active' : ''}">${icon(n.icon)}<span>${n.label}</span></a>`).join('') : `
  <a href="/">${icon('home')}<span>Home</span></a>
  <a href="/login">${icon('exam')}<span>Sign in</span></a>
  <a href="/register">${icon('spark')}<span>Create account</span></a>`}
  ${user && (user.role === 'admin' || user.role === 'superadmin' || user.role === 'moderator') ? `<div class="drawer-sec">Administration</div><a href="/admin">${icon('gear')}<span>Admin dashboard</span></a>` : ''}
  ${user ? `<div class="drawer-sec">Account</div><a href="/upgrade">${icon('spark')}<span>Upgrade</span></a><button id="logoutBtn" class="linklike">${icon('gear')}<span>Sign out</span></button>` : ''}
  <div class="drawer-foot">Independent study platform.<br>Not affiliated with NOUN.</div>
</nav>
<div id="scrim" class="scrim hidden"></div>
<main id="view" class="${examChrome ? 'exam-main' : ''}">
${body}
</main>
${user && !examChrome ? `<nav class="bottomnav" aria-label="Quick navigation">
  ${['/dashboard', '/courses', '/cbt', '/tutor'].map((h) => {
    const n = NAV.find((x) => x.href === h);
    return `<a href="${h}" class="${active === h ? 'active' : ''}">${icon(n.icon)}<span>${n.label}</span></a>`;
  }).join('')}
  <button id="moreBtn" aria-label="More pages">${icon('menu')}<span>More</span></button>
</nav>` : ''}
<div id="sheet" class="sheet hidden" role="dialog" aria-label="All pages">
  <div class="sheet-head"><strong>All pages</strong><button id="sheetClose" class="icon-btn" aria-label="Close">✕</button></div>
  <div class="sheet-grid">${NAV.map((n) => `<a href="${n.href}" class="${active === n.href ? 'active' : ''}">${icon(n.icon)}<span>${n.label}</span></a>`).join('')}</div>
</div>
<div id="toasts" class="toasts" aria-live="polite"></div>
<div id="modal" class="modal hidden" role="dialog" aria-modal="true"></div>
<script>window.__BOOT = { csrf: ${JSON.stringify(csrf || '')}, user: ${JSON.stringify(user || null)}, page: document.querySelector('.page-root')?.dataset.page || null, pageId: document.querySelector('.page-root')?.dataset.id || null, ai: ${ai ? 'true' : 'false'} };</script>
<script type="module" src="/public/app.js"></script>
<noscript><div class="noscript">AJ NOUN CBT INTELLIGENCE needs JavaScript enabled to run examinations and sync your progress.</div></noscript>
<footer class="footer${examChrome ? ' hidden' : ''}">AJ NOUN CBT INTELLIGENCE is an independent study platform for NOUN students. It is <strong>not</strong> an official NOUN website and is not endorsed by the National Open University of Nigeria. Scores here are practice estimates only.</footer>
</body>
</html>`;
}
