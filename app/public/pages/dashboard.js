import { api, spinner, escapeHtml, pct, scoreClass, fmtDate, emptyState, toast } from '../app.js';

export default async function (root) {
  root.innerHTML = `<section>${spinner('Loading your dashboard…')}</section>`;
  let d;
  try { d = await api('/api/dashboard'); }
  catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Could not load dashboard', e.message)}</div></section>`; return; }
  const { stats, recent, courses, due_cards, open_mistakes, sessions, readiness } = d;
  const name = window.__BOOT.user?.name?.split(' ')[0] || 'there';
  const s = stats;
  root.innerHTML = `
  <section>
    <h1>Welcome back, ${escapeHtml(name)} 👋</h1>
    <p class="muted small">${s.exams ? `${s.exams} exam${s.exams > 1 ? 's' : ''} completed · ${s.streak}-day streak` : 'Let\'s get you exam-ready. Start by uploading a course material.'}</p>
    ${readiness.score != null ? `
    <div class="card" style="margin:12px 0">
      <div class="row between wrap">
        <div>
          <h3 style="margin:0">Exam readiness</h3>
          <span class="muted small">${readiness.band} · target ${readiness.target}%</span>
        </div>
        <div class="badge-score ${scoreClass(readiness.score)}">${readiness.score}</div>
      </div>
      <div class="progress" style="margin:10px 0"><span style="width:${readiness.score}%"></span></div>
      <div class="small muted">Preparation estimate — not a prediction of your actual result. <a href="/analytics">See breakdown</a></div>
    </div>` : ''}
    <div class="stat-row" style="margin:12px 0">
      ${[
        [s.courses, 'Courses'], [s.exams, 'Exams done'], [s.avg ? pct(s.avg) : '—', 'Average'],
        [s.best ? pct(s.best) : '—', 'Best score'], [s.answered, 'Questions answered'], [s.accuracy ? pct(s.accuracy) : '—', 'Accuracy'],
        [s.streak + '🔥', 'Streak'], [due_cards, 'Cards due'],
      ].map(([v, k]) => `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div></div>`).join('')}
    </div>
    <div class="grid c2">
      <div class="card">
        <h2>Quick actions</h2>
        <div class="grid c2" style="gap:8px">
          <a class="btn" href="/cbt">▶ Start CBT</a>
          <a class="btn ghost" href="/upload">📄 Upload material</a>
          <a class="btn ghost" href="/generate">✨ AI question generator</a>
          <a class="btn ghost" href="/tutor">💬 AI tutor</a>
          <a class="btn ghost" href="/flashcards">🃏 Flashcards${due_cards ? ` (${due_cards})` : ''}</a>
          <a class="btn ghost" href="/mistakes">🧠 Mistakes${open_mistakes ? ` (${open_mistakes})` : ''}</a>
          <a class="btn ghost" href="/analytics">📈 Analytics</a>
          <a class="btn ghost" href="/planner">🗓️ Study planner</a>
        </div>
      </div>
      <div class="card">
        <h2>Recommended next</h2>
        ${readiness.activities?.length ? readiness.activities.map((a) => `<div class="list-item"><span>${escapeHtml(a)}</span></div>`).join('') : '<p class="muted small">Take your first CBT to unlock recommendations.</p>'}
        <hr class="sep">
        <h3>My courses</h3>
        ${courses.length ? `<div class="chips">${courses.map((c) => `<a class="chip" href="/courses/${c.id}">${escapeHtml(c.code)}</a>`).join('')}</div>` : '<p class="muted small">No courses yet — <a href="/courses">add your first course</a>.</p>'}
        ${sessions.length ? `<hr class="sep"><h3>Upcoming study sessions</h3>${sessions.map((x) => `<div class="row between small" style="padding:4px 0"><span>${escapeHtml(x.topic)} ${x.code ? `<span class="tag info">${x.code}</span>` : ''}</span><span class="muted">${x.scheduled_for}</span></div>`).join('')}` : ''}
      </div>
    </div>
    <div class="card" style="margin-top:12px">
      <div class="row between"><h2>Recent results</h2><a class="small" href="/history">View all →</a></div>
      ${recent.length ? recent.map((r) => `
        <a class="list-item" href="/results/${r.id}" style="color:inherit">
          <div class="badge-score ${scoreClass(r.percent)}" style="min-width:46px;height:46px;font-size:.95rem">${Math.round(r.percent)}</div>
          <div style="flex:1">
            <strong>${escapeHtml(r.title)}</strong> ${r.code ? `<span class="tag info">${r.code}</span>` : ''}
            <div class="muted small">${r.score}/${r.total} correct · ${fmtDate(r.submitted_at)}</div>
          </div>
        </a>`).join('') : emptyState('📝', 'No examinations yet', 'Generate questions from an uploaded material, then run your first timed CBT.', '<a class="btn sm" href="/upload">Upload material</a>')}
    </div>
  </section>`;
}
