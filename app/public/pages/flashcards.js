import { api, toast, escapeHtml, spinner, emptyState, closeModal, openModal } from '../app.js';

export default async function (root) {
  root.innerHTML = `<section>${spinner()}</section>`;
  let decks, courses = [];
  try {
    [{ decks }, { courses }] = await Promise.all([api('/api/flashcards/decks'), api('/api/courses?scope=mine')]);
  } catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Load error', e.message)}</div></section>`; return; }
  root.innerHTML = `
  <section>
    <h1>Flashcards</h1>
    <p class="muted small">Generated from your materials with spaced repetition — difficult cards return sooner, mastered cards later.</p>
    <div class="card" style="margin:12px 0">
      <h3>Generate a new deck</h3>
      ${courses.length ? `
      <label for="courseSel">Course *</label>
      <select id="courseSel">${courses.map((c) => `<option value="${c.id}">${escapeHtml(c.code)} — ${escapeHtml(c.title)}</option>`).join('')}</select>
      <div class="grid c2" style="gap:0 12px">
        <div><label for="countSel">Cards</label><select id="countSel">${[10, 15, 20, 30, 40, 60].map((n) => `<option ${n === 20 ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div><label for="titleIn">Deck title</label><input id="titleIn" placeholder="Auto-named from source"></div>
      </div>
      <button class="btn block" id="genBtn" style="margin-top:12px">🃏 Generate deck</button><div id="genStatus" class="small muted" style="margin-top:6px"></div>`
      : '<div class="notice">Add a course and upload material first — <a href="/courses">go to courses</a>.</div>'}
    </div>
    <h2>My decks</h2>
    ${decks.length ? decks.map((d) => `
      <div class="card" style="margin-bottom:10px">
        <div class="row between wrap">
          <div><strong>${escapeHtml(d.title)}</strong> ${d.code ? `<span class="tag info">${escapeHtml(d.code)}</span>` : ''}
          <div class="muted small">${d.card_count} cards · ${d.mastered} mastered · ${d.due} due for review</div></div>
          <div class="btn-row">
            <a class="btn sm" href="/flashcards/${d.id}">Study</a>
            <a class="btn sm ghost" href="/flashcards/${d.id}?mode=due">Due only (${d.due})</a>
            <button class="btn sm danger" data-del="${d.id}">✕</button>
          </div>
        </div>
      </div>`).join('') : emptyState('🃏', 'No decks yet', 'Generate your first flashcard deck from an uploaded material.')}
  </section>`;
  $('#genBtn')?.addEventListener('click', async () => {
    const btn = $('#genBtn'); btn.disabled = true; btn.textContent = 'Generating deck…';
    try {
      const out = await api('/api/flashcards/decks', { method: 'POST', body: { course_id: $('#courseSel').value, count: Number($('#countSel').value), title: $('#titleIn').value || undefined } });
      toast(`${out.count} cards generated`, 'ok');
      location.href = `/flashcards/${out.deck_id}`;
    } catch (e) { toast(e.message, 'err'); btn.disabled = false; btn.textContent = '🃏 Generate deck'; }
  });
  root.addEventListener('click', async (e) => {
    const del = e.target.closest('[data-del]');
    if (del) {
      try { await api(`/api/flashcards/decks/${del.dataset.del}`, { method: 'DELETE' }); toast('Deck deleted'); location.reload(); } catch (err) { toast(err.message, 'err'); }
    }
  });
}
