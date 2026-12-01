import { api, escapeHtml, spinner, pct, scoreClass, fmtSecs, toast, emptyState } from '../app.js';

export default async function (root, resultId) {
  root.innerHTML = `<section>${spinner('Loading result…')}</section>`;
  let d;
  try { d = await api(`/api/results/${resultId}`); }
  catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Result unavailable', e.message)}</div></section>`; return; }
  const { result, exam, questions } = d;
  root.innerHTML = `
  <section>
    <div class="card pad center" style="margin-bottom:12px">
      <h1>${escapeHtml(exam.title)}</h1>
      ${exam.course ? `<p class="muted small">${escapeHtml(exam.course.code)} — ${escapeHtml(exam.course.title)}</p>` : ''}
      <div class="badge-score ${scoreClass(result.percent)}" style="margin:12px auto">${result.percent}%</div>
      <p><strong>${result.score} / ${result.total}</strong> correct</p>
      <div class="row wrap" style="justify-content:center;gap:10px;margin-top:8px">
        <span class="tag ok">✔ ${result.correct} correct</span>
        <span class="tag bad">✘ ${result.wrong} wrong</span>
        <span class="tag warn">◻ ${result.unanswered} unanswered</span>
        <span class="tag">⏱ ${fmtSecs(result.time_spent_sec)}</span>
        ${result.auto_submitted ? '<span class="tag warn">auto-submitted (time expired)</span>' : ''}
      </div>
    </div>
    <div class="card" style="margin-bottom:12px">
      <h2>Topic performance</h2>
      ${result.topic_breakdown.map((t) => `
        <div style="margin:8px 0">
          <div class="row between small"><span>${escapeHtml(t.topic)}</span><span class="muted">${t.correct}/${t.total} · ${Math.round((t.correct / t.total) * 100)}%</span></div>
          <div class="progress"><span style="width:${(t.correct / t.total) * 100}%"></span></div>
        </div>`).join('')}
    </div>
    <div class="card">
      <h2>Answer review</h2>
      ${questions.map((q) => `
      <div class="list-item" style="align-items:flex-start">
        <div style="flex:1">
          <strong>${q.n}. ${escapeHtml(q.text)}</strong>
          <div style="margin:6px 0">${q.options.map((o, i) => {
            const cls = i === q.correct_idx ? 'opt correct' : i === q.selected_idx && i !== q.correct_idx ? 'opt wrong' : 'opt';
            return `<div class="${cls}" style="cursor:default"><span class="letter">${'ABCD'[i]}</span><span>${escapeHtml(o)}${i === q.correct_idx ? ' ✅' : i === q.selected_idx ? ' ← your answer ✗' : ''}</span></div>`;
          }).join('')}</div>
          ${q.selected_idx == null ? '<div class="small" style="color:var(--warn)">Not answered.</div>' : ''}
          ${q.explanation ? `<div class="explain small"><strong>Explanation:</strong> ${escapeHtml(q.explanation)}</div>` : ''}
          <div class="small muted">${escapeHtml(q.topic || 'General')} ${q.source_doc ? ` · source: ${escapeHtml(q.source_doc)}` : ''} ${q.source_page ? `· page ${q.source_page}` : ''} ${q.source_quote ? `· “${escapeHtml(q.source_quote.slice(0, 160))}”` : ''}</div>
        </div>
      </div>`).join('')}
    </div>
    <div class="btn-row" style="margin:14px 0;justify-content:center">
      <a class="btn" href="/cbt">↻ Take another exam</a>
      <a class="btn ghost" href="/history">Exam history</a>
      <a class="btn ghost" href="/mistakes">Review mistakes</a>
    </div>
  </section>`;
}
