import { api, toast, escapeHtml, spinner, emptyState, closeModal, openModal } from '../app.js';

export default async function (root) {
  root.innerHTML = `<section>${spinner()}</section>`;
  let banks, courses = [];
  try {
    [{ banks }, { courses }] = await Promise.all([api('/api/past-questions'), api('/api/courses?scope=mine')]);
  } catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Load error', e.message)}</div></section>`; return; }
  root.innerHTML = `
  <section>
    <h1>Past Questions Library</h1>
    <div class="notice">⚠ Unverified past questions are <strong>user-submitted</strong> and clearly labelled as such. This platform never fabricates “official NOUN past questions”. Administrators can verify banks after checking them. Respect copyright when uploading third-party material.</div>
    <div class="card" style="margin:10px 0">
      <h3>Add past questions (typed entry)</h3>
      ${courses.length ? `
      <label for="pCourse">Course *</label>
      <select id="pCourse">${courses.map((c) => `<option value="${c.id}">${escapeHtml(c.code)}</option>`).join('')}</select>
      <div class="grid c2" style="gap:0 12px">
        <div><label for="pTitle">Title (session/e.g.)</label><input id="pTitle" placeholder="2023/2024 1st semester"></div>
        <div><label for="pQs">Questions (JSON list)</label></div>
      </div>
      <textarea id="pQs" placeholder='[{"text":"What is...","options":["a","b","c","d"],"correct":0,"explanation":"..."}]' style="min-height:140px;font-family:monospace;font-size:.8rem"></textarea>
      <button class="btn block" id="addBtn" style="margin-top:10px">Add past questions</button>`
      : '<div class="notice">Add a course first — <a href="/courses">course library</a>.</div>'}
    </div>
    <input id="q" placeholder="Search past question banks…" aria-label="Search" style="margin-bottom:10px">
    <div id="list"></div>
  </section>`;
  const renderList = (list) => {
    $('#list', root).innerHTML = list.length ? list.map((b) => `
      <div class="card" style="margin-bottom:10px">
        <div class="row between wrap">
          <div><strong>${escapeHtml(b.name)}</strong> ${b.code ? `<span class="tag info">${escapeHtml(b.code)}</span>` : ''}
          ${b.verified ? '<span class="tag ok">✓ verified by moderator</span>' : '<span class="tag warn">unverified · user-submitted</span>'}
          <div class="muted small">${b.question_count} questions</div></div>
          <div class="btn-row"><a class="btn sm" href="/cbt?bank=${b.id}">Practice</a><a class="btn sm ghost" href="/cbt?bank=${b.id}">Timed simulation</a></div>
        </div>
      </div>`).join('') : emptyState('🗃️', 'No past questions yet', 'Add past papers as typed entries above.');
  };
  renderList(banks);
  $('#q', root).addEventListener('input', (e) => {
    const v = e.target.value.toLowerCase();
    renderList(banks.filter((b) => `${b.name} ${b.code}`.toLowerCase().includes(v)));
  });
  $('#addBtn')?.addEventListener('click', async () => {
    try {
      const questions = JSON.parse($('#pQs', root).value);
      const out = await api('/api/past-questions', { method: 'POST', body: { course_id: $('#pCourse', root).value, title: $('#pTitle', root).value, session: $('#pTitle', root).value, questions } });
      toast(`${out.count} past questions saved (unverified)`, 'ok');
      setTimeout(() => location.reload(), 900);
    } catch (e) { toast(e.message.includes('JSON') ? 'Invalid JSON — check the format of your pasted questions.' : e.message, 'err'); }
  });
}
