import { api, toast, escapeHtml, spinner, emptyState } from '../app.js';

export default async function (root) {
  root.innerHTML = `<section>${spinner()}</section>`;
  let courses = [];
  try { ({ courses } = await api('/api/courses?scope=mine')); }
  catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Load error', e.message)}</div></section>`; return; }
  const pre = new URLSearchParams(location.search).get('course') || '';
  root.innerHTML = `
  <section style="max-width:720px">
    <h1>AI Exam Insights</h1>
    <p class="muted small">Analyses YOUR uploaded materials and past-question banks to build a prioritized revision guide. It identifies heavily-covered concepts — it can never know your actual upcoming exam questions.</p>
    ${courses.length ? `
    <div class="card" style="margin:12px 0">
      <label for="courseSel">Course to analyse *</label>
      <select id="courseSel">${courses.map((c) => `<option value="${c.id}" ${c.id === pre ? 'selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.title)}</option>`).join('')}</select>
      <button class="btn block" id="runBtn" style="margin-top:12px">💡 Build revision guide</button>
    </div>
    <div id="out"></div>` : emptyState('📚', 'Add a course first', 'Upload materials so the insight engine has something to analyse.', '<a class="btn" href="/courses">Go to courses</a>')}
  </section>`;
  $('#runBtn')?.addEventListener('click', async () => {
    const btn = $('#runBtn'); btn.disabled = true; btn.textContent = 'Analysing material…';
    try {
      const out = await api('/api/insights', { method: 'POST', body: { course_id: $('#courseSel').value } });
      const g = out.guide;
      $('#out', root).innerHTML = `
      <div class="card">
        <div class="row between wrap"><h2>Revision guide · ${escapeHtml(out.course.code)}</h2><span class="tag ${out.engine === 'ai' ? 'ok' : 'warn'}">${out.engine === 'ai' ? 'AI analysis' : 'offline analysis'}</span></div>
        <p class="muted small">${escapeHtml(g.guide_intro || '')}</p>
        ${(g.priority_topics || []).map((p, i) => `
          <div class="list-item" style="align-items:flex-start"><div style="flex:1">
          <strong>${i + 1}. ${escapeHtml(p.topic)}</strong>
          <div class="muted small">${escapeHtml(p.why || '')}</div>
          ${p.evidence ? `<div class="explain small">📎 ${escapeHtml(p.evidence)}</div>` : ''}
          </div></div>`).join('')}
        ${g.study_advice ? `<div class="notice blue">📚 ${escapeHtml(g.study_advice)}</div>` : ''}
        <p class="hint">Evidence base: ${out.evidence.topics_scanned} recurring topics · ${out.evidence.definitions} definitions · ${out.evidence.theories} theories · ${out.evidence.dates} dated facts · ${out.evidence.past_questions} past questions. ${escapeHtml(out.evidence.disclaimer)}</p>
        <div class="btn-row" style="margin-top:10px"><a class="btn" href="/generate?course=${out.course.id}">Generate questions on these</a><a class="btn ghost" href="/flashcards">Make flashcards</a></div>
      </div>`;
    } catch (e) { toast(e.message, 'err'); }
    btn.disabled = false; btn.textContent = '💡 Build revision guide';
  });
  if (pre) $('#runBtn')?.click();
}
