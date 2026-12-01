import { api, toast, escapeHtml, spinner, emptyState, confirmDialog } from '../app.js';

export default async function (root) {
  root.innerHTML = `<section>${spinner()}</section>`;
  let data, courses = [];
  try {
    [{ mistakes: all }, { courses }] = await Promise.all([api('/api/mistakes'), api('/api/courses?scope=mine')]);
  } catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Load error', e.message)}</div></section>`; return; }
  let filterCourse = '', filterMastered = '';
  const render = () => {
    const list = all.filter((m) => (!filterCourse || m.course_id === filterCourse) && (filterMastered === '' || String(m.mastered) === filterMastered));
    root.innerHTML = `
    <section>
      <h1>Mistake Bank</h1>
      <p class="muted small">${all.filter((m) => !m.mastered).length} unresolved of ${all.length}. Every wrong answer lands here with its explanation so you can re-drill it.</p>
      <div class="card" style="margin:10px 0">
        <div class="row wrap" style="gap:10px">
          <select id="fCourse" style="max-width:280px"><option value="">All courses</option>${courses.map((c) => `<option value="${c.id}" ${c.id === filterCourse ? 'selected' : ''}>${escapeHtml(c.code)}</option>`).join('')}</select>
          <select id="fMastered" style="max-width:200px"><option value="">All statuses</option><option value="0" ${filterMastered === '0' ? 'selected' : ''}>Not mastered</option><option value="1" ${filterMastered === '1' ? 'selected' : ''}>Mastered</option></select>
        </div>
      </div>
      ${list.length === 0 ? emptyState('🎉', all.length ? 'Nothing matching this filter' : 'No mistakes saved yet', all.length ? 'Try a different filter.' : 'Mistakes appear automatically when you answer incorrectly in a CBT.', '<a class="btn" href="/cbt">Take a CBT</a>') : `
      ${list.map((m) => `
      <div class="card" style="margin-bottom:10px" data-mid="${m.id}">
        <div class="row between wrap">
          <span class="tag info">${escapeHtml(m.topic || 'General')}</span>
          <span class="row" style="gap:6px">
            ${m.attempts > 1 ? `<span class="tag warn">${m.attempts} attempts</span>` : ''}
            ${m.mastered ? '<span class="tag ok">mastered</span>' : ''}
          </span>
        </div>
        <p style="margin:8px 0"><strong>${escapeHtml(m.question_text)}</strong></p>
        <div>${JSON.parse(JSON.stringify(m.options)).map((o, i2) => `<div class="opt" style="cursor:default;${i2 === m.correct_idx ? 'border-color:rgba(52,211,153,.6);background:rgba(52,211,153,.08)' : i2 === m.last_wrong_idx ? 'border-color:rgba(248,113,113,.6);background:rgba(248,113,113,.06)' : ''}"><span class="letter">${'ABCD'[i2]}</span><span>${escapeHtml(o)}${i2 === m.correct_idx ? ' ✅' : i2 === m.last_wrong_idx ? ' ← you chose this ✗' : ''}</span></div>`).join('')}</div>
        ${m.explanation ? `<div class="explain small">${escapeHtml(m.explanation)}</div>` : ''}
        ${m.source_note ? `<div class="small muted">📎 ${escapeHtml(m.source_note)}</div>` : ''}
        <div class="btn-row" style="margin-top:10px">
          <button class="btn sm ${m.mastered ? 'ghost' : ''}" data-practice="${m.id}">🎯 Practise now</button>
          ${m.mastered ? '' : `<button class="btn sm ghost" data-master="${m.id}">Mark mastered</button>`}
          <button class="btn sm danger" data-remove="${m.id}">Remove</button>
        </div>
        <div class="fb small" style="margin-top:8px"></div>
      </div>`).join('')}
      ${all.filter((m) => !m.mastered).length ? `<div class="card center"><button class="btn" id="practiceAll">🎯 Practise all unresolved</button></div>` : ''}
      </section>`};
  render();

  root.addEventListener('change', (e) => {
    if (e.target.id === 'fCourse') { filterCourse = e.target.value; render(); }
    if (e.target.id === 'fMastered') { filterMastered = e.target.value; render(); }
  });
  root.addEventListener('click', async (e) => {
    const prac = e.target.closest('[data-practice]');
    const master = e.target.closest('[data-master]');
    const remove = e.target.closest('[data-remove]');
    if (prac) {
      const card = prac.closest('[data-mid]');
      const sel = card.querySelector('.practice-select');
      if (sel) { sel.remove(); return; }
      const m = all.find((x) => x.id === prac.dataset.practice);
      const box = card.querySelector('.fb');
      box.innerHTML = `<div class="practice-select">${m.options.map((o, i2) => `<button class="opt" data-opt="${i2}"><span class="letter">${'ABCD'[i2]}</span><span>${escapeHtml(o)}</span></button>`).join('')}</div>`;
      box.addEventListener('click', async (ev) => {
        const opt = ev.target.closest('[data-opt]');
        if (!opt) return;
        try {
          const out = await api(`/api/mistakes/${m.id}/practice`, { method: 'POST', body: { selected: Number(opt.dataset.opt) } });
          box.innerHTML = out.correct ? '<span class="tag ok">Correct! Marked as mastered 🎉</span>' : `<span class="tag bad">Not yet — correct answer is ${'ABCD'[out.correct_idx]}. ${escapeHtml(out.explanation || '')}</span>`;
          const item = all.find((x) => x.id === m.id);
          item.attempts++; item.mastered = out.correct ? 1 : 0;
        } catch (err) { toast(err.message, 'err'); }
      }, { once: true });
    }
    if (master) {
      try { await api(`/api/mistakes/${master.dataset.master}/master`, { method: 'POST', body: {} }); toast('Marked as mastered', 'ok'); const m2 = all.find((x) => x.id === master.dataset.master); if (m2) m2.mastered = 1; render(); } catch (err) { toast(err.message, 'err'); }
    }
    if (remove) {
      if (await confirmDialog({ title: 'Remove this mistake?', okLabel: 'Remove', danger: true })) {
        try { await api(`/api/mistakes/${remove.dataset.remove}`, { method: 'DELETE' }); all = all.filter((x) => x.id !== remove.dataset.remove); render(); } catch (err) { toast(err.message, 'err'); }
      }
    }
    if (e.target.closest('#practiceAll')) {
      toast('Practise mistakes one by one with 🎯 Practise now on each card.');
    }
  });
}
