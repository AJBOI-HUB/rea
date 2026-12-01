import { api, toast, confirmDialog, escapeHtml, emptyState, spinner, fmtDate } from '../app.js';

export default async function (root, id) {
  root.innerHTML = `<section>${spinner()}</section>`;
  let d;
  try { d = await api(`/api/courses/${id}`); }
  catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Course unavailable', e.message)}</div></section>`; return; }
  const { course: c, materials, banks, enrolled } = d;
  root.innerHTML = `
  <section>
    <a class="small" href="/courses">← Course library</a>
    <h1 style="margin-top:6px">${escapeHtml(c.code)} — ${escapeHtml(c.title)}</h1>
    <p class="muted small">${escapeHtml(c.description || 'No description')} ${c.level ? `· Level ${escapeHtml(c.level)}` : ''} ${c.semester ? `· ${escapeHtml(c.semester)} semester` : ''}</p>
    <div class="btn-row" style="margin:10px 0">
      <a class="btn" href="/upload?course=${c.id}">📄 Upload material</a>
      <a class="btn ghost" href="/generate?course=${c.id}">✨ Generate questions</a>
      <a class="btn ghost" href="/cbt?course=${c.id}">▶ Start CBT</a>
      <a class="btn ghost" href="/insights?course=${c.id}">💡 Exam insights</a>
      ${enrolled ? '' : '<button class="btn ok" id="enrollBtn">＋ Add to my library</button>'}
    </div>
    <div class="grid c2">
      <div class="card">
        <h2>Materials</h2>
        ${materials.length ? materials.map((m) => `
          <div class="list-item">
            <div style="flex:1">
              <strong class="small">${escapeHtml(m.filename)}</strong>
              <div class="muted small">${fmtDate(m.uploaded_at)} · ${(m.size_bytes / 1024).toFixed(0)} KB ${m.pages ? `· ~${m.pages} pages` : ''} ${m.char_count ? `· ${m.char_count.toLocaleString()} chars` : ''}</div>
              ${m.error ? `<div class="small" style="color:var(--bad)">${escapeHtml(m.error)}</div>` : ''}
            </div>
            <span class="tag ${m.status === 'ready' ? 'ok' : m.status === 'failed' ? 'bad' : 'warn'}">${m.status}</span>
            <button class="btn sm ghost" data-reproc="${m.id}" title="Reprocess">↻</button>
            <button class="btn sm ghost" data-text="${m.id}" title="View extracted text">👁</button>
            <button class="btn sm danger" data-delm="${m.id}" title="Delete">✕</button>
          </div>`).join('') : emptyState('📄', 'No materials yet', 'Upload PDF, DOCX or TXT course materials to generate questions.')}
      </div>
      <div class="card">
        <h2>Question banks</h2>
        ${banks.length ? banks.map((b) => `
          <div class="list-item">
            <div style="flex:1"><strong class="small">${escapeHtml(b.name)}</strong>
              <div class="muted small">${b.question_count} questions · ${b.kind}${b.kind === 'past' ? (b.verified ? ' · verified' : ' · unverified (user-submitted)') : ''}</div></div>
            <a class="btn sm ghost" href="/cbt?bank=${b.id}">Practice</a>
          </div>`).join('') : emptyState('❓', 'No question banks yet', 'Generate questions from your materials or add past questions.')}
      </div>
    </div>
  </section>`;
  $('#enrollBtn')?.addEventListener('click', async () => {
    await api(`/api/courses/${id}/enroll`, { method: 'POST', body: {} });
    toast('Added to your library', 'ok');
  });
  root.addEventListener('click', async (e) => {
    const reproc = e.target.closest('[data-reproc]');
    const delm = e.target.closest('[data-delm]');
    const text = e.target.closest('[data-text]');
    if (reproc) {
      try { await api(`/api/materials/${reproc.dataset.reproc}/reprocess`, { method: 'POST', body: {} }); toast('Reprocessing…', 'ok'); setTimeout(() => location.reload(), 1200); } catch (err) { toast(err.message, 'err'); }
    }
    if (delm) {
      if (await confirmDialog({ title: 'Delete material?', body: 'Questions already generated stay, but the source file and extracted text are removed.', okLabel: 'Delete', danger: true })) {
        try { await api(`/api/materials/${delm.dataset.delm}`, { method: 'DELETE' }); toast('Deleted', 'ok'); location.reload(); } catch (err) { toast(err.message, 'err'); }
      }
    }
    if (text) {
      try {
        const out = await api(`/api/materials/${text.dataset.text}/text`);
        const body = out.chunks.map((c2) => `${c2.page_start ? `<span class="tag">p.${c2.page_start}</span> ` : ''}${escapeHtml(c2.content.slice(0, 700))}`).join('<hr class="sep">') || '(empty)';
        const m = document.getElementById('modal');
        m.innerHTML = `<div class="card pad"><h3>${escapeHtml(out.material.filename)}</h3><p class="muted small">${out.material.pages ?? '?'} pages · ${out.material.char_count.toLocaleString()} characters extracted</p><div style="max-height:56vh;overflow:auto">${body}</div><div class="btn-row" style="justify-content:flex-end;margin-top:10px"><button class="btn ghost" onclick="document.getElementById('modal').classList.add('hidden')">Close</button></div></div>`;
        m.classList.remove('hidden');
        m.onclick = (ev) => { if (ev.target === m) m.classList.add('hidden'); };
      } catch (err) { toast(err.message, 'err'); }
    }
  });
}
