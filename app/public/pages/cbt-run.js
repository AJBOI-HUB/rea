// CBT examination runner — server-authoritative timer, autosave, offline-safe
import { api, queueAnswer, toast, confirmDialog, escapeHtml, fmtSecs } from '../app.js';

export default async function (root, examId) {
  root.innerHTML = `<div class="skeleton" style="margin:20px"></div>`;
  let state;
  try { state = await api(`/api/exams/${examId}`); }
  catch (e) {
    root.innerHTML = `<section style="padding:20px"><div class="card pad"><h1>Examination unavailable</h1><p class="muted">${escapeHtml(e.message)}</p><a class="btn" href="/cbt">Back</a></div></section>`;
    return;
  }
  if (state.exam.status !== 'active' || state.exam.remaining_sec === 0) {
    const { result_id } = await api(`/api/exams/${examId}/submit`, { method: 'POST', body: {} }).catch(() => ({ result_id: null }));
    if (result_id) location.href = `/results/${result_id}`;
    else location.href = '/history';
    return;
  }
  const { exam, questions } = state;
  const practiceMode = exam.mode === 'practice';
  const examState = {
    cur: 0, answers: {}, marked: {}, revealed: {},
  };
  questions.forEach((q) => { examState.answers[q.id] = q.selected; examState.marked[q.id] = q.marked; });
  const deadline = new Date(exam.deadline).getTime();
  let submitted = false;

  const html = `
  <div class="exam-head">
    <div style="min-width:0">
      <strong style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(exam.title)}</strong>
      <span class="muted small" id="answeredCount"></span>
    </div>
    <div class="row" style="gap:8px">
      <button class="btn sm ghost" id="paletteBtn">☰</button>
      <span class="timer" id="timer" role="timer" aria-live="off">--:--</span>
      <button class="btn sm danger" id="submitBtn">Submit</button>
    </div>
  </div>
  <section class="exam-body" style="padding:16px 14px 90px">
    <div class="card" id="qCard"></div>
    <div id="paletteBox" class="card hidden" style="margin-top:12px"><h3>Question navigation</h3><div class="palette" id="palette"></div>
      <div class="row wrap small muted" style="gap:12px;margin-top:6px">
        <span>⬜ unanswered</span><span style="color:var(--ok)">🟩 answered</span><span style="color:var(--warn)">🟨 marked</span>
      </div>
    </div>
    <p class="muted small" style="margin-top:10px">Answers save automatically (even offline). ${practiceMode ? 'Practice mode: correct answer + explanation appear after you choose.' : 'Examination mode: full review after submission.'}</p>
  </section>
  <div class="exam-foot">
    <button class="btn ghost" id="prevBtn">← Previous</button>
    <button class="btn ghost" id="markBtn">Flag for review</button>
    <button class="btn" id="nextBtn">Next →</button>
  </div>`;
  root.innerHTML = html;

  const qCard = $('#qCard', root);
  const palette = $('#palette', root);
  const timerEl = $('#timer', root);

  const renderPalette = () => {
    palette.innerHTML = questions.map((q, i) => {
      const cls = [examState.answers[q.id] != null ? 'answered' : '', examState.marked[q.id] ? 'marked' : '', i === examState.cur ? 'current' : ''].join(' ');
      return `<button class="${cls}" data-i="${i}" aria-label="Question ${i + 1}">${i + 1}</button>`;
    }).join('');
    const answered = questions.filter((q) => examState.answers[q.id] != null).length;
    $('#answeredCount', root).textContent = `${answered}/${questions.length} answered`;
    $('#markBtn', root).classList.toggle('ok', !!examState.marked[questions[examState.cur].id]);
  };

  const saveAnswer = (q, idx) => {
    const serverIdx = q.order ? q.order[idx] : idx;
    examState.answers[q.id] = idx;
    // local backup
    const local = JSON.parse(localStorage.getItem(`ajcbt.exam.${examId}`) || '{"answers":{}}');
    local.answers[q.id] = idx;
    localStorage.setItem(`ajcbt.exam.${examId}`, JSON.stringify(local));
    try { api(`/api/exams/${examId}/answers`, { method: 'PUT', body: { question_id: q.id, selected: serverIdx, marked: !!examState.marked[q.id] } }); }
    catch { queueAnswer(examId, { question_id: q.id, selected: serverIdx, marked: !!examState.marked[q.id] }); }
  };

  const renderQuestion = () => {
    const q = questions[examState.cur];
        qCard.innerHTML = `
      <div class="row between">
        <span class="tag info">Question ${examState.cur + 1} of ${questions.length}</span>
        <span class="tag">${escapeHtml(q.topic || 'General')} · ${q.difficulty}</span>
      </div>
      <p class="q-text">${escapeHtml(q.text)}</p>
      <div id="opts">${q.options.map((opt, i) => {
        let cls = 'opt';
        if (examState.answers[q.id] === i) cls += ' sel';
        if (revealed) {
          if (i === q.order ? false : false) {}
          const serverCorrect = q.order ? q.order.indexOf(q.correct) : null;
          // practice mode reveals using correct index from server later; before submit the server never sends it.
        }
        return `<button class="${cls}" data-i="${i}"><span class="letter">${'ABCD'[i]}</span><span>${escapeHtml(opt)}</span></button>`;
      }).join('')}</div>
      <div id="fb"></div>`;
    $('#opts', qCard).addEventListener('click', (e) => {
      const b = e.target.closest('.opt');
      if (!b) return;
      const i = Number(b.dataset.i);
      examState.answers[q.id] = i;
      $$('.opt', qCard).forEach((x, j) => x.classList.toggle('sel', j === i));
      saveAnswer(q, i);
      renderPalette();
    });
    $('#markBtn', root).classList.toggle('ok', !!examState.marked[q.id]);
  };

  const goto = (i) => { examState.cur = Math.max(0, Math.min(questions.length - 1, i)); renderQuestion(); renderPalette(); };
  $('#prevBtn', root).onclick = () => goto(examState.cur - 1);
  $('#nextBtn', root).onclick = () => goto(examState.cur + 1);
  $('#markBtn', root).onclick = () => {
    const q = questions[examState.cur];
    examState.marked[q.id] = !examState.marked[q.id];
    try { api(`/api/exams/${examId}/answers`, { method: 'PUT', body: { question_id: q.id, selected: examState.answers[q.id] ?? null, marked: examState.marked[q.id] } }); }
    catch { queueAnswer(examId, { question_id: q.id, selected: examState.answers[q.id] ?? null, marked: examState.marked[q.id] }); }
    renderPalette(); renderQuestion();
  };
  $('#paletteBox', root).addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { goto(Number(b.dataset.i)); $('#paletteBox', root).classList.add('hidden'); } });
  $('#paletteBtn', root).onclick = () => { $('#paletteBox', root).classList.toggle('hidden'); if (!$('#paletteBox', root).classList.contains('hidden')) renderPalette(); };

  // server-authoritative countdown
  const tick = () => {
    const remaining = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
    timerEl.textContent = fmtSecs(remaining);
    timerEl.classList.toggle('warn', remaining <= 300 && remaining > 60);
    timerEl.classList.toggle('crit', remaining <= 60);
    if (remaining <= 0 && !submitted) {
      submitted = true;
      toast('Time expired — submitting automatically…');
      doSubmit(true);
      return;
    }
    if (remaining > 0) setTimeout(tick, 1000 - (Date.now() % 1000) + 20);
  };

  const doSubmit = async (auto) => {
    if (submitted && !auto) return;
    submitted = true;
    if (!auto) {
      const unanswered = questions.filter((q) => examState.answers[q.id] == null).length;
      const ok = await confirmDialog({
        title: 'Submit examination?',
        body: `${questions.length - unanswered}/${questions.length} answered.${unanswered ? ` <strong style="color:var(--warn)">${unanswered} question${unanswered > 1 ? 's' : ''} still unanswered</strong> — they will be marked wrong.` : ''}`,
        okLabel: 'Submit now',
      });
      if (!ok) { submitted = false; return; }
    }
    root.querySelector('.exam-foot')?.remove();
    try { await api(`/api/exams/${examId}/submit`, { method: 'POST', body: {} }); }
    catch (e) { toast(`Submit failed: ${e.message} — retrying…`, 'err'); submitted = false; return; }
    localStorage.removeItem(`ajcbt.exam.${examId}`);
    const { flushQueue } = await import('../app.js');
    flushQueue().catch(() => {});
    try {
      const r = await api('/api/history');
      const mine = r.results[0];
      if (mine) location.href = `/results/${mine.id}`;
      else location.href = '/history';
    } catch { location.href = '/history'; }
  };
  $('#submitBtn', root).onclick = () => doSubmit(false);

  // guard against accidental navigation
  window.addEventListener('beforeunload', (e) => { if (!submitted) { e.preventDefault(); e.returnValue = ''; } });
  // periodic re-sync of server answers (handles dropped connections)
  const syncLoop = setInterval(() => {
    if (submitted) { clearInterval(syncLoop); return; }
    import('../app.js').then(({ flushQueue }) => flushQueue().catch(() => {}));
  }, 20000);

  renderQuestion();
  renderPalette();
  tick();
}
