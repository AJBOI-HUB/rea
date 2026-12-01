import { api, toast, escapeHtml, spinner, emptyState, pct } from '../app.js';

const QCOUNTS = [10, 20, 30, 40, 50, 60, 100];
const QTYPES = [
  ['mcq', 'Multiple-choice'], ['definition', 'Definition'], ['conceptual', 'Conceptual'],
  ['application', 'Application'], ['historical', 'Historical (dates/names)'], ['theory', 'Theory-based'], ['scenario', 'Scenario-based'],
];

export default async function (root) {
  root.innerHTML = `<section>${spinner()}</section>`;
  let courses, selectedCourse = new URLSearchParams(location.search).get('course') || '';
  try { ({ courses } = await api('/api/courses?scope=mine')); }
  catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Load error', e.message)}</div></section>`; return; }
  if (!courses.length) {
    root.innerHTML = `<section><div class="card pad">${emptyState('📚', 'Add a course first', 'The question generator works from your uploaded course materials.', '<a class="btn" href="/courses">Go to courses</a>')}</div></section>`;
    return;
  }
  root.innerHTML = `
  <section>
    <h1>AI Question Generator</h1>
    <p class="muted small">Questions are generated strictly from YOUR uploaded material, validated, de-duplicated, and saved to a question bank. ${window.__BOOT.ai ? 'AI provider connected.' : 'AI provider not configured — using the offline source-grounded generator.'}</p>
    <div class="card">
      <label for="courseSel">Course *</label>
      <select id="courseSel">${courses.map((c) => `<option value="${c.id}" ${c.id === selectedCourse ? 'selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.title)}</option>`).join('')}</select>
      <label for="matSel">Source material</label>
      <select id="matSel"><option value="">All processed materials for this course</option></select>
      <label for="topicsSel">Focus topics (optional — comma separated)</label>
      <input id="topicsSel" placeholder="e.g. data structures, sorting, complexity">
      <div class="grid c2" style="gap:0 12px">
        <div>
          <label for="countSel">Number of questions *</label>
          <select id="countSel">${QCOUNTS.map((n) => `<option ${n === 20 ? 'selected' : ''}>${n}</option>`).join('')}</select>
        </div>
        <div>
          <label for="diffSel">Difficulty *</label>
          <select id="diffSel"><option value="mixed">Mixed</option><option value="easy">Easy</option><option value="intermediate">Intermediate</option><option value="difficult">Difficult</option></select>
        </div>
      </div>
      <div class="fieldset"><legend>Question types</legend>
        <div class="chips" id="typeChips">${QTYPES.map(([v, l], i) => `<button type="button" class="chip ${i < 2 ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>
      </div>
      <button class="btn block" id="genBtn" style="margin-top:14px">✨ Generate questions</button>
      <div id="genStatus" class="small muted" style="margin-top:8px"></div>
    </div>
    <div id="results"></div>
  </section>`;

  const loadMaterials = async () => {
    const cid = $('#courseSel').value;
    try {
      const d = await api(`/api/courses/${cid}`);
      $('#matSel').innerHTML = '<option value="">All processed materials for this course</option>' +
        d.materials.filter((m) => m.status === 'ready').map((m) => `<option value="${m.id}">${escapeHtml(m.filename)} (${m.pages ?? '?'}p)</option>`).join('') +
        (d.materials.length ? '' : '');
      if (!d.materials.some((m) => m.status === 'ready')) {
        $('#genStatus').innerHTML = '⚠ No processed material for this course yet. <a href="/upload">Upload one</a> first.';
      } else {
        $('#genStatus').textContent = '';
      }
    } catch { /* noop */ }
  };
  $('#courseSel').addEventListener('change', loadMaterials);
  loadMaterials();

  const pickedTypes = () => $$('#typeChips .chip.on').map((c) => c.dataset.v);
  $('#typeChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (chip) chip.classList.toggle('on');
  });

  $('#genBtn').addEventListener('click', async () => {
    const btn = $('#genBtn');
    btn.disabled = true; btn.textContent = 'Generating…';
    $('#genStatus').textContent = 'Extracting, generating and validating questions. This can take 30–60 seconds.';
    try {
      const out = await api('/api/generate', {
        method: 'POST',
        body: {
          course_id: $('#courseSel').value,
          material_id: $('#matSel').value || undefined,
          count: Number($('#countSel').value),
          difficulty: $('#diffSel').value,
          qtypes: pickedTypes().length ? pickedTypes() : ['mcq', 'conceptual'],
          topics: $('#topicsSel').value.split(',').map((s) => s.trim()).filter(Boolean),
        },
      });
      if (out.count === 0) {
        toast(out.message || 'No new questions — all were duplicates.', 'err');
        $('#genStatus').textContent = out.message || '';
        return;
      }
      toast(`${out.count} questions generated (${out.engine === 'ai' ? 'AI' : 'offline engine'})`, 'ok');
      $('#genStatus').textContent = '';
      renderQuestions(out);
    } catch (e) {
      if (e.data?.can_fallback) {
        $('#genStatus').textContent = '';
        if (confirm(`${e.message}\n\nGenerate with the offline source-grounded engine instead?`)) {
          try {
            const out = await api('/api/generate', {
              method: 'POST',
              body: { course_id: $('#courseSel').value, material_id: $('#matSel').value || undefined, count: Number($('#countSel').value), difficulty: $('#diffSel').value, topics: $('#topicsSel').value.split(',').map((s) => s.trim()).filter(Boolean), use_ai: false },
            });
            toast(`${out.count} questions generated (offline engine)`, 'ok');
            renderQuestions(out);
          } catch (e2) { toast(e2.message, 'err'); }
        }
      } else {
        toast(e.message, 'err');
        $('#genStatus').textContent = '';
      }
    } finally {
      btn.disabled = false; btn.textContent = '✨ Generate questions';
    }
  });

  const renderQuestions = (out) => {
    $('#results').innerHTML = `
    <div class="card" style="margin-top:14px">
      <div class="row between wrap"><h2>Generated set — ${out.count} questions</h2>
        <div class="btn-row"><a class="btn sm" href="/cbt?bank=${out.bank_id}">▶ Practice this set</a><a class="btn sm ghost" href="/courses/${$('#courseSel').value}">Course page</a></div>
      </div>
      <p class="muted small">Review the answer keys below. Each question shows its source page when the material provides page numbers.</p>
      ${out.questions.map((q, i) => `
        <div class="list-item" style="align-items:flex-start">
          <div style="flex:1">
            <strong>${i + 1}. ${escapeHtml(q.text)}</strong>
            <div class="muted small" style="margin:4px 0">${q.options.map((o, j) => `${'ABCD'[j]}. ${escapeHtml(o)}${j === q.correct_idx ? ' ✅' : ''}`).join(' · ')}</div>
            <div class="explain small">${escapeHtml(q.explanation || '')} ${q.page ? `<span class="tag info">source p.${q.page}</span>` : ''}</div>
          </div>
        </div>`).join('')}
    </div>`;
    $('#results').scrollIntoView({ behavior: 'smooth' });
  };
}
