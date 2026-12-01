import { api, toast, escapeHtml, emptyState, spinner, fmtDate } from '../app.js';

export default async function (root) {
  root.innerHTML = `<section>${spinner('Loading…')}</section>`;
  let courses;
  try { ({ courses } = await api('/api/courses?scope=mine')); }
  catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Could not load', e.message)}</div></section>`; return; }
  const preselect = new URLSearchParams(location.search).get('course') || '';
  const statusTag = (s) => `<span class="tag ${s === 'ready' ? 'ok' : s === 'failed' ? 'bad' : 'warn'}">${s}</span>`;
  const render = (materials, courses2) => {
    root.innerHTML = `
    <section>
      <h1>Upload Course Material</h1>
      <p class="muted small">PDF, DOCX or TXT · up to 25 MB per file. Text is extracted, sectioned and indexed for the question generator, flashcards and tutor. Scanned image-only PDFs are rejected clearly — OCR is not available on this deployment.</p>
      ${courses2.length === 0 ? `<div class="notice">You need a course first. <a href="/courses">Create or add a course</a>, then come back to upload materials.</div>` : `
      <div class="card" style="margin:12px 0">
        <label for="courseSel">Assign to course *</label>
        <select id="courseSel">${courses2.map((c) => `<option value="${c.id}" ${c.id === preselect ? 'selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.title)}</option>`).join('')}</select>
        <label for="fileInput">Files *</label>
        <input id="fileInput" type="file" multiple accept=".pdf,.docx,.txt,.md,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" style="padding:.5rem">
        <p class="hint">Tip: you can select several files at once. Text-based PDFs work best.</p>
        <button class="btn block" id="upBtn" style="margin-top:12px">Upload & process</button>
        <div id="upProgress" class="progress hidden" style="margin-top:10px"><span style="width:0%"></span></div>
        <div id="upStatus" class="small muted" style="margin-top:6px"></div>
      </div>`}
      <div class="card">
        <h2>My uploaded materials</h2>
        <div id="matList">${materials.length ? materials.map((m) => `
          <div class="list-item" data-id="${m.id}">
            <div style="flex:1">
              <strong class="small">${escapeHtml(m.filename)}</strong>
              <div class="muted small">${escapeHtml(courses2.find((c) => c.id === m.course_id)?.code || '')} · ${fmtDate(m.uploaded_at)} · ${(m.size_bytes / 1024).toFixed(0)} KB${m.pages ? ` · ${m.pages}p` : ''}${m.char_count ? ` · ${m.char_count.toLocaleString()} chars` : ''}</div>
              ${m.error ? `<div class="small" style="color:var(--bad)">${escapeHtml(m.error)}</div>` : ''}
            </div>
            ${statusTag(m.status)}
            <a class="btn sm ghost" href="/generate?course=${m.course_id}">Use</a>
            <button class="btn sm ghost" data-link="${m.id}" title="Signed download link">⬇</button>
            <button class="btn sm danger" data-del="${m.id}">✕</button>
          </div>`).join('') : emptyState('📄', 'No materials uploaded yet', 'Your uploads are private to your account.')}
        </div>
      </div>
    </section>`;
    bind(materials);
  };
  const bind = () => {
    $('#upBtn')?.addEventListener('click', async () => {
      const files = $('#fileInput').files;
      const courseId = $('#courseSel').value;
      if (!files.length) return toast('Choose at least one file.', 'err');
      const btn = $('#upBtn'); btn.disabled = true; btn.textContent = 'Uploading…';
      const fd = new FormData();
      fd.append('course_id', courseId);
      for (const f of files) fd.append('files', f, f.name);
      $('#upProgress').classList.remove('hidden');
      const span = $('#upProgress span');
      // fake-safe progress: XHR for real upload progress
      try {
        const xhr = new XMLHttpRequest();
        const res = await new Promise((resolve, reject) => {
          xhr.open('POST', '/api/materials');
          xhr.setRequestHeader('x-csrf-token', document.cookie.match(/(?:^|;\s*)csrf=([^;]+)/)?.[1] || '');
          xhr.upload.onprogress = (e) => { if (e.lengthComputable) { span.style.width = `${Math.round((e.loaded / e.total) * 90)}%`; $('#upStatus').textContent = `Uploading… ${Math.round((e.loaded / e.total) * 100)}%`; } };
          xhr.onload = () => resolve({ status: xhr.status, data: JSON.parse(xhr.responseText || '{}') });
          xhr.onerror = () => reject(new Error('Network error during upload.'));
          xhr.send(fd);
        });
        if (res.status !== 201) throw new Error(res.data.message || 'Upload failed.');
        span.style.width = '100%';
        $('#upStatus').textContent = 'Uploaded. Extracting text in the background…';
        toast('Uploaded — processing started', 'ok');
        setTimeout(() => load(), 1500); // refresh statuses
        btn.disabled = false; btn.textContent = 'Upload & process';
      } catch (err) {
        toast(err.message, 'err');
        btn.disabled = false; btn.textContent = 'Upload & process';
        $('#upProgress').classList.add('hidden');
      }
    });
    root.addEventListener('click', async (e) => {
      const del = e.target.closest('[data-del]');
      const link = e.target.closest('[data-link]');
      if (del) {
        try { await api(`/api/materials/${del.dataset.del}`, { method: 'DELETE' }); toast('Deleted', 'ok'); load(); } catch (err) { toast(err.message, 'err'); }
      }
      if (link) {
        try {
          const out = await api(`/api/materials/${link.dataset.link}/link`, { method: 'POST', body: {} });
          const a = document.createElement('a');
          a.href = out.url; a.download = '';
          document.body.appendChild(a); a.click(); a.remove();
          toast(`Download link valid for ${out.expires_in}s`, 'ok');
        } catch (err) { toast(err.message, 'err'); }
      }
    });
  };
  const load = async () => {
    // materials across all my courses
    const all = [];
    for (const c of courses) {
      try { const d = await api(`/api/courses/${c.id}`); for (const m of d.materials) all.push({ ...m, course_id: c.id }); } catch { /* skip */ }
    }
    render(all, courses);
  };
  load().catch((e) => { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Error', e.message)}</div></section>`; });
}
