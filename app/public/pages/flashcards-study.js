import { api, toast, escapeHtml, emptyState } from '../app.js';

export default async function (root, deckId) {
  const mode = new URLSearchParams(location.search).get('mode') || 'all';
  root.innerHTML = `<section>${emptyState('⏳', 'Loading deck…', '')}</section>`;
  let d;
  try { d = await api(`/api/flashcards/decks/${deckId}?mode=${mode}`); }
  catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Deck unavailable', e.message)}</div></section>`; return; }
  let { deck, cards } = d;
  if (mode === 'difficult') cards = cards.filter((c) => !c.mastered);
  let order = [...cards.keys()];
  let i = 0; let flipped = false;
  const stats = { again: 0, hard: 0, good: 0, easy: 0 };
  root.innerHTML = `
  <section>
    <a class="small" href="/flashcards">← Decks</a>
    <h1 style="margin-top:4px">${escapeHtml(deck.title)}</h1>
    <p class="muted small" id="progressLine"></p>
    ${cards.length === 0 ? emptyState('✅', mode === 'due' ? 'Nothing due right now' : 'No cards', mode === 'due' ? 'All cards are scheduled for later. Come back tomorrow or study the full deck.' : 'Generate a deck first.') : `
    <div class="flash-scene"><div class="flash-card" id="card" tabindex="0" role="button" aria-label="Flip card">
      <div class="flash-face front"><span class="topic tag info" id="frontTopic"></span><div id="frontText" style="font-size:1.05rem"></div><p class="muted small" style="position:absolute;bottom:12px;left:22px">Tap to flip · show answer</p></div>
      <div class="flash-face back"><span class="topic tag info" id="backTopic"></span><div id="backText"></div></div>
    </div></div>
    <div class="btn-row" style="justify-content:center;margin:10px 0">
      <button class="btn ghost" id="prevBtn">← Prev</button>
      <button class="btn ghost" id="shuffleBtn">🔀 Shuffle</button>
      <button class="btn ghost" id="nextBtn">Next →</button>
    </div>
    <div class="btn-row" style="justify-content:center">
      <button class="btn danger" data-rate="again">😩 Again</button>
      <button class="btn ghost" data-rate="hard">🤔 Hard</button>
      <button class="btn ghost" data-rate="good">🙂 Good</button>
      <button class="btn ok" data-rate="easy">😎 Easy</button>
    </div>
    <div class="btn-row" style="justify-content:center;margin-top:10px">
      <button class="btn ghost sm" id="flagBtn">🚩 Mark difficult</button>
      <button class="btn ghost sm" id="masterBtn">✓ Mastered</button>
    </div>
    <p class="center muted small" id="ratingStats" style="margin-top:10px"></p>`}
  </section>`;
  if (!cards.length) return;
  const cardEl = $('#card', root);
  const render = () => {
    const c = cards[order[i]];
    $('#frontText', root).textContent = c.front;
    $('#backText', root).textContent = c.back;
    $('#frontTopic', root).textContent = c.topic || `Card ${i + 1}`;
    $('#backTopic', root).textContent = `${c.topic || ''} · ${c.difficulty} · box ${c.box}`;
    cardEl.classList.toggle('flipped', flipped);
    const done = i + 1;
    $('#progressLine', root).textContent = `Card ${done}/${cards.length} · ${Object.entries(stats).filter(([, v]) => v).map(([k, v]) => `${k}:${v}`).join(' · ') || 'start rating cards'}`;
  };
  const next = () => { i = (i + 1) % cards.length; flipped = false; render(); };
  const prev = () => { i = (i - 1 + cards.length) % cards.length; flipped = false; render(); };
  cardEl.addEventListener('click', () => { flipped = !flipped; cardEl.classList.toggle('flipped', flipped); });
  cardEl.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flipped = !flipped; cardEl.classList.toggle('flipped', flipped); } });
  $('#prevBtn', root).onclick = prev;
  $('#nextBtn', root).onclick = next;
  $('#shuffleBtn', root).onclick = () => { for (let x = order.length - 1; x > 0; x--) { const j = Math.floor(Math.random() * (x + 1)); [order[x], order[j]] = [order[j], order[x]]; } i = 0; flipped = false; render(); toast('Shuffled'); };
  root.addEventListener('click', async (e) => {
    const rate = e.target.closest('[data-rate]');
    if (rate) {
      const c = cards[order[i]];
      stats[rate.dataset.rate]++;
      try { await api(`/api/flashcards/${c.id}/review`, { method: 'POST', body: { rating: rate.dataset.rate } }); } catch (err) { toast(err.message, 'err'); }
      next();
    }
  });
  $('#flagBtn', root).onclick = async () => { const c = cards[order[i]]; try { const out = await api(`/api/flashcards/${c.id}/flag`, { method: 'POST', body: {} }); toast(out.flagged ? 'Marked as difficult' : 'Unmarked', 'ok'); } catch (err) { toast(err.message, 'err'); } };
  $('#masterBtn', root).onclick = async () => {
    const c = cards[order[i]];
    try { await api(`/api/flashcards/${c.id}/review`, { method: 'POST', body: { rating: 'easy' } }); await api(`/api/flashcards/${c.id}/review`, { method: 'POST', body: { rating: 'easy' } }); toast('Progressed towards mastered', 'ok'); next(); } catch (err) { toast(err.message, 'err'); }
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') next();
    if (e.key === 'ArrowLeft') prev();
    if (e.key === ' ') { e.preventDefault(); flipped = !flipped; cardEl.classList.toggle('flipped', flipped); }
  });
  render();
}
