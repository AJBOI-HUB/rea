import { api, toast, escapeHtml, spinner, emptyState, confirmDialog } from '../app.js';

export default async function (root) {
  root.innerHTML = `<section>${spinner()}</section>`;
  let data, courses = [];
  try {
    [{ courses }] = await Promise.all([api('/api/courses?scope=mine')]);
    data = await api('/api/planner');
  } catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Load error', e.message)}</div></section>`; return; }
  const { plans, sessions, week_start } = data;
  const days = [...Array(7)].map((_, i) => {
    const d = new Date(week_start + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  root.innerHTML = `
  <section>
    <h1>Smart Study Planner</h1>
    <p class="muted small">Plans generate a week of sessions prioritized by your weakest topics and exam proximity.</p>
    <div class="grid c2">
      <div class="card">
        <h2>New plan</h2>
        ${courses.length ? `
        <label for="pTitle">Title</label><input id="pTitle" placeholder="e.g. CIT 202 finals">
        <label for="pCourse">Course</label><select id="pCourse"><option value="">General</option>${courses.map((c) => `<option value="${c.id}">${escapeHtml(c.code)}</option>`).join('')}</select>
        <div class="grid c2" style="gap:0 12px">
          <div><label for="pDate">Exam date</label><input type="date" id="pDate"></div>
          <div><label for="pTarget">Daily minutes</label><select id="pTarget">${[15, 30, 45, 60, 90, 120].map((m) => `<option ${m === 45 ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
        </div>
        <button class="btn block" id="addPlan" style="margin-top:12px">Create plan + suggested week</button>`
        : '<div class="notice">Add a course first — <a href="/courses">course library</a>.</div>'}
        <hr class="sep">
        <h3>My plans</h3>
        ${plans.length ? plans.map((p) => `
          <div class="list-item"><div style="flex:1"><strong class="small">${escapeHtml(p.title)}</strong>
          <div class="muted small">${p.code || 'General'} · ${p.exam_date ? `exam ${p.exam_date}` : 'no exam date'} · ${p.daily_target_min} min/day</div></div>
          <button class="btn sm danger" data-delplan="${p.id}">✕</button></div>`).join('') : '<p class="muted small">No plans yet.</p>'}
      </div>
      <div class="card">
        <h2>Add session</h2>
        <label for="sTopic">Topic</label><input id="sTopic" placeholder="e.g. Sorting algorithms">
        <div class="grid c2" style="gap:0 12px">
          <div><label for="sCourse">Course</label><select id="sCourse"><option value="">General</option>${courses.map((c) => `<option value="${c.id}">${escapeHtml(c.code)}</option>`).join('')}</select></div>
          <div><label for="sDay">Day</label><select id="sDay">${days.map((d, i) => `<option value="${d}">${dayNames[i]} ${d.slice(5)}</option>`).join('')}</select></div>
        </div>
        <label for="sMin">Minutes</label><select id="sMin">${[15, 30, 45, 60, 90].map((m) => `<option ${m === 30 ? 'selected' : ''}>${m}</option>`).join('')}</select>
        <button class="btn block" id="addSession" style="margin-top:12px">＋ Add session</button>
      </div>
    </div>
    <div class="card" style="margin-top:12px">
      <h2>This week</h2>
      <div class="grid c2x3" style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr))">
        ${days.map((d, i) => {
          const list = sessions.filter((s) => s.scheduled_for === d);
          return `<div class="card" style="padding:10px"><strong class="small">${dayNames[i]}</strong> <span class="muted small">${d.slice(5)}</span>
          ${list.map((s) => `
            <div class="list-item" style="padding:6px 0;border-color:var(--line)">
              <div style="flex:1">
                <div class="small" style="${s.done ? 'text-decoration:line-through;opacity:.6' : ''}">${escapeHtml(s.topic)}</div>
                <div class="muted small">${s.code || ''} · ${s.minutes}m</div>
              </div>
              <button class="btn sm ${s.done ? 'ok' : 'ghost'}" data-toggle="${s.id}" aria-label="Toggle done">${s.done ? '✓' : '○'}</button>
            </div>`).join('') || '<p class="muted small">—</p>'}
          </div>`;
        }).join('')}
      </div>
    </div>
  </section>`;
  $('#addPlan')?.addEventListener('click', async () => {
    try {
      await api('/api/planner/plans', { method: 'POST', body: { title: $('#pTitle').value, course_id: $('#pCourse').value || undefined, exam_date: $('#pDate').value || undefined, daily_target_min: Number($('#pTarget').value) } });
      toast('Plan created with a suggested week', 'ok');
      setTimeout(() => location.reload(), 800);
    } catch (e) { toast(e.message, 'err'); }
  });
  $('#addSession')?.addEventListener('click', async () => {
    try {
      await api('/api/planner/sessions', { method: 'POST', body: { topic: $('#sTopic').value, course_id: $('#sCourse').value || undefined, scheduled_for: $('#sDay').value, minutes: Number($('#sMin').value) } });
      toast('Session added', 'ok'); setTimeout(() => location.reload(), 700);
    } catch (e) { toast(e.message, 'err'); }
  });
  root.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-toggle]');
    if (t) { try { await api(`/api/planner/sessions/${t.dataset.toggle}/toggle`, { method: 'POST', body: {} }); location.reload(); } catch (err) { toast(err.message, 'err'); } }
    const dp = e.target.closest('[data-delplan]');
    if (dp && await confirmDialog({ title: 'Delete plan?', body: 'Its suggested sessions are removed too.', okLabel: 'Delete', danger: true })) {
      try { await api(`/api/planner/plans/${dp.dataset.delplan}`, { method: 'DELETE' }); location.reload(); } catch (err) { toast(err.message, 'err'); }
    }
  });
}
