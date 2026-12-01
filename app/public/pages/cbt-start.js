import { api, toast, escapeHtml, spinner, emptyState } from '../app.js';

export default async function (root) {
  root.innerHTML = `<section>${spinner()}</section>`;
  let courses = [];
  try { ({ courses } = await api('/api/courses?scope=mine')); } catch { /* handled below */ }
  const activeExam = await api('/api/dashboard').then((d) => null).catch(() => null);
  const preCourse = new URLSearchParams(location.search).get('course') || '';
  const preBank = new URLSearchParams(location.search).get('bank') || '';
  const topicsFor = {};
  const loadTopics = async (cid) => {
    if (!cid || topicsFor[cid]) return topicsFor[cid] || [];
    try { const d = await api(`/api/courses/${cid}/topics`); topicsFor[cid] = d.topics; return d.topics; } catch { return []; }
  };
  root.innerHTML = `
  <section style="max-width:560px">
    <h1>Start a CBT</h1>
    <p class="muted small">The exam clock runs on the server — refreshing or going offline never stops it or deletes answers.</p>
    <div class="card">
      <label for="bankSel">Question source *</label>
      <select id="bankSel">
        <option value="">Course question pool (recommended)</option>
      </select>
      <div id="courseWrap">
        <label for="courseSel">Course *</label>
        <select id="courseSel"><option value="">— choose a course —</option>${courses.map((c) => `<option value="${c.id}" ${c.id === preCourse ? 'selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.title)}</option>`).join('')}</select>
      </div>
      <div class="grid c2" style="gap:0 12px">
        <div><label for="countSel">Questions</label><select id="countSel">${[10, 20, 30, 40, 50, 60, 100].map((n) => `<option ${n === 20 ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div><label for="durSel">Duration (minutes)</label><select id="durSel">${[5, 10, 15, 20, 30, 45, 60, 90, 120, 180].map((n) => `<option ${n === 30 ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div><label for="diffSel">Difficulty</label><select id="diffSel"><option value="mixed">Mixed</option><option value="easy">Easy</option><option value="intermediate">Intermediate</option><option value="difficult">Difficult</option></select></div>
        <div><label for="modeSel">Mode</label><select id="modeSel"><option value="exam">Examination mode (feedback after submit)</option><option value="practice">Practice mode (instant feedback)</option></select></div>
      </div>
      <div id="topicWrap"></div>
      <div class="checkline"><input type="checkbox" id="shuffleQ" checked><label for="shuffleQ" style="margin:0">Randomize question order</label></div>
      <div class="checkline"><input type="checkbox" id="shuffleO" checked><label for="shuffleO" style="margin:0">Randomize option order</label></div>
      <button class="btn block" id="startBtn" style="margin-top:14px">▶ Start examination</button>
      <p class="hint" style="margin-top:8px">Practise honestly: results feed your readiness score and analytics.</p>
    </div>
  </section>`;
  const bankSel = $('#bankSel', root), courseWrap = $('#courseWrap', root);
  bankSel?.addEventListener('change', async () => {
    if (!bankSel.value) { courseWrap.style.display = ''; return; }
    courseWrap.style.display = 'none';
  });
  // populate banks
  try {
    const { banks } = await api('/api/banks');
    for (const b of banks) bankSel.appendChild(new Option(`${b.name} (${b.question_count} q)`, b.id));
    if (preBank) bankSel.value = preBank;
    if (preBank) courseWrap.style.display = 'none';
  } catch { /* noop */ }
  $('#courseSel', root).addEventListener('change', async (e) => {
    const topics = await loadTopics(e.target.value);
    $('#topicWrap', root).innerHTML = topics.length ? `
      <div class="fieldset"><legend>Topic coverage (optional)</legend>
      <div class="chips">${topics.slice(0, 20).map((t) => `<button type="button" class="chip" data-topic="${escapeHtml(t)}">${escapeHtml(t.length > 28 ? t.slice(0, 28) + '…' : t)}</button>`).join('')}</div></div>` : '';
    $('#topicWrap', root).addEventListener('click', (ev) => { const c = ev.target.closest('.chip'); if (c) c.classList.toggle('on'); });
  });
  if (preCourse) $('#courseSel', root).dispatchEvent(new Event('change'));
  $('#startBtn', root).addEventListener('click', async () => {
    const btn = $('#startBtn', root); btn.disabled = true; btn.textContent = 'Preparing exam…';
    try {
      const out = await api('/api/exams', {
        method: 'POST',
        body: {
          course_id: bankSel.value ? undefined : $('#courseSel', root).value,
          bank_id: bankSel.value || undefined,
          count: Number($('#countSel', root).value),
          duration_min: Number($('#durSel', root).value),
          difficulty: $('#diffSel', root).value,
          mode: $('#modeSel', root).value,
          shuffle_questions: $('#shuffleQ', root).checked,
          shuffle_options: $('#shuffleO', root).checked,
          topics: $$('#topicWrap .chip.on').map((c) => c.dataset.topic),
        },
      });
      location.href = `/cbt/${out.exam_id}`;
    } catch (e) {
      if (e.data?.exam_id && confirm('You already have an exam in progress. Resume it?')) return location.href = `/cbt/${e.data.exam_id}`;
      toast(e.message, 'err');
      btn.disabled = false; btn.textContent = '▶ Start examination';
    }
  });
}
