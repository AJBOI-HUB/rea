import { api, escapeHtml, spinner, emptyState, pct, scoreClass, toast } from '../app.js';

export default async function (root) {
  root.innerHTML = `<section>${spinner('Crunching your numbers…')}</section>`;
  let a;
  try { a = await api('/api/analytics'); }
  catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Load error', e.message)}</div></section>`; return; }
  const t = a.totals;
  root.innerHTML = `
  <section>
    <h1>Performance Analytics</h1>
    <p class="muted small">Every number here comes from your real examination records.</p>
    <div class="stat-row" style="margin:12px 0">
      ${[[t.exams, 'Exams'], [t.avg ? pct(t.avg) : '—', 'Average'], [t.accuracy ? pct(t.accuracy) : '—', 'Accuracy'], [t.answered, 'Answered'],
        [Math.round(t.study_minutes / 60 * 10) / 10 + 'h', 'Time studied'], [t.flashcard_reviews, 'Card reviews'], [t.streak + '🔥', 'Streak'], [t.mistakes, 'Open mistakes']]
        .map(([v, k]) => `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div></div>`).join('')}
    </div>
    ${a.series.length ? `
    <div class="card">
      <h2>Score trend</h2>
      <div class="bar-chart">${a.series.slice(-14).map((s) => `<div class="bar" style="height:${Math.max(3, s.percent)}%" title="${escapeHtml(s.title)}: ${Math.round(s.percent)}%"><span>${Math.round(s.percent)}</span><span class="lbl">${s.code || 'CBT'}</span></div>`).join('')}</div>
    </div>` : ''}
    <div class="grid c2" style="margin-top:12px">
      <div class="card">
        <h2>Topic mastery</h2>
        ${a.topics.length ? a.topics.slice(0, 12).map((tp) => `
          <div style="margin:6px 0">
            <div class="row between small"><span>${escapeHtml(tp.topic)}</span><span class="muted">${tp.correct}/${tp.total}</span></div>
            <div class="progress"><span style="width:${tp.percent}%;background:${tp.percent >= 70 ? 'linear-gradient(90deg,#059669,#34d399)' : tp.percent >= 50 ? 'linear-gradient(90deg,#b45309,#fbbf24)' : 'linear-gradient(90deg,#b91c1c,#f87171)'}"></span></div>
          </div>`).join('') : emptyState('📊', 'No topic data yet', 'Take exams to build topic mastery.', '<a class="btn sm" href="/cbt">Take a CBT</a>')}
      </div>
      <div class="card">
        <h2>Course progress</h2>
        ${a.courses.length ? `<table class="table"><thead><tr><th>Course</th><th>Exams</th><th>Average</th></tr></thead><tbody>
          ${a.courses.map((c) => `<tr><td>${escapeHtml(c.code)}</td><td>${c.exams}</td><td>${c.avg != null ? pct(c.avg) : '—'}</td></tr>`).join('')}</tbody></table>`
        : '<p class="muted small">Add courses to see per-course progress.</p>'}
        <hr class="sep">
        <h3>Strong topics 💪</h3>
        ${t.strong.length ? t.strong.map((s) => `<span class="tag ok" style="margin:2px">${escapeHtml(s.topic)} ${s.percent}%</span>`).join('') : '<p class="muted small">Not enough data yet.</p>'}
        <hr class="sep">
        <h3>Weak topics 🎯</h3>
        ${t.weak.length ? t.weak.map((s) => `<span class="tag bad" style="margin:2px">${escapeHtml(s.topic)} ${s.percent}%</span>`).join('') : '<p class="muted small">Not enough data yet.</p>'}
      </div>
    </div>
    <div class="card" style="margin-top:12px" id="aiAnalysis">
      <div class="row between wrap"><h2>AI performance analysis</h2><button class="btn sm" id="analyzeBtn">Analyse my performance</button></div>
      <div id="aiOut" class="small muted">Runs on your actual scores, topics and mistake patterns.${window.__BOOT.ai ? '' : ' (AI offline — deterministic analysis used.)'}</div>
    </div>
    <div class="card" style="margin-top:12px">
      <h2>Readiness estimate</h2><div id="readinessOut" class="small muted">Calculating…</div>
    </div>
  </section>`;
  $('#analyzeBtn', root).addEventListener('click', async () => {
    const btn = $('#analyzeBtn'); btn.disabled = true; btn.textContent = 'Analysing…';
    try {
      const out = await api('/api/ai/performance-analysis', { method: 'POST', body: {} });
      const an = out.analysis;
      $('#aiOut', root).innerHTML = `
        <p>${escapeHtml(an.summary || '')}</p>
        ${an.focus_areas?.length ? `<h3 style="margin-top:10px">Focus areas</h3>${an.focus_areas.map((f) => `<div class="explain small"><strong>${escapeHtml(f.topic)}</strong> — ${escapeHtml(f.reason || '')}<br><em>→ ${escapeHtml(f.action || '')}</em></div>`).join('') : ''}
        ${an.strengths?.length ? `<h3 style="margin-top:10px">Strengths</h3><div class="chips">${an.strengths.map((s) => `<span class="chip">${escapeHtml(s)}</span>`).join('')}</div>` : ''}
        ${an.readiness_note ? `<p class="hint" style="margin-top:10px">${escapeHtml(an.readiness_note)}</p>` : ''}`;
    } catch (e) { toast(e.message, 'err'); }
    btn.disabled = false; btn.textContent = 'Analyse my performance';
  });
  api('/api/readiness').then((r) => {
    $('#readinessOut', root).innerHTML = r.score == null
      ? 'Take at least one examination to unlock your readiness estimate.'
      : `<div class="row between wrap"><div><strong style="font-size:1.3rem">${r.score}/100</strong> — ${escapeHtml(r.band)} (target ${r.target}%)</div></div>
      <div class="progress" style="margin:8px 0"><span style="width:${r.score}%"></span></div>
      ${r.components.map((c) => `<div class="row between small" style="padding:3px 0"><span>${escapeHtml(c.name)} <span class="muted">(${c.weight}% weight · ${escapeHtml(c.detail)})</span></span><strong>${c.value}</strong></div>`).join('')}
      <p class="hint">${escapeHtml(r.disclaimer)}</p>`;
  }).catch(() => { $('#readinessOut', root).textContent = 'Could not load readiness.'; });
}
