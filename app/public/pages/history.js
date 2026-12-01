import { api, escapeHtml, spinner, scoreClass, fmtDate, emptyState, emptyState as es } from '../app.js';

export default async function (root) {
  root.innerHTML = `<section>${spinner('Loading history…')}</section>`;
  let results;
  try { ({ results } = await api('/api/history')); }
  catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Load error', e.message)}</div></section>`; return; }
  root.innerHTML = `
  <section>
    <h1>Examination History</h1>
    <p class="muted small">${results.length} completed examinations. Accessible from any device on your account.</p>
    <div class="table-wrap card" style="padding:6px">
    ${results.length ? `<table class="table">
      <thead><tr><th>Exam</th><th>Course</th><th>Score</th><th>%</th><th>Time</th><th>When</th><th></th></tr></thead>
      <tbody>${results.map((r) => `
        <tr>
          <td>${escapeHtml(r.title)} ${r.mode === 'practice' ? '<span class="tag">practice</span>' : ''}</td>
          <td>${r.code ? `<span class="tag info">${escapeHtml(r.code)}</span>` : '<span class="muted">—</span>'}</td>
          <td>${r.score}/${r.total}</td>
          <td><span class="badge-score ${scoreClass(r.percent)}" style="min-width:42px;height:30px;font-size:.8rem">${Math.round(r.percent)}%</span></td>
          <td class="muted">${Math.round(r.time_spent_sec / 60)}m</td>
          <td class="muted small">${fmtDate(r.submitted_at)}</td>
          <td><a class="btn sm ghost" href="/results/${r.id}">Review</a></td>
        </tr>`).join('')}</tbody>
    </table>` : emptyState('📝', 'No examinations yet', 'Your completed CBTs and scores will be listed here.', '<a class="btn" href="/cbt">Start your first CBT</a>')}
    </div>
  </section>`;
}
