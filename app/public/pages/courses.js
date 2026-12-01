import { api, toast, openModal, closeModal, confirmDialog, escapeHtml, emptyState, spinner } from '../app.js';

function courseForm(c = {}) {
  return `<form id="courseForm">
    <label for="cc">Course code *</label><input id="cc" value="${escapeHtml(c.code || '')}" placeholder="e.g. CIT 202" required maxlength="40">
    <label for="ct">Course title *</label><input id="ct" value="${escapeHtml(c.title || '')}" placeholder="e.g. Structured Programming" required maxlength="200">
    <label for="cd">Description</label><textarea id="cd" maxlength="1000" placeholder="What this course covers…">${escapeHtml(c.description || '')}</textarea>
    <div class="grid c2" style="gap:0 12px">
      <div><label for="cf">Faculty</label><input id="cf" value="${escapeHtml(c.faculty || '')}" maxlength="120"></div>
      <div><label for="cp">Department</label><input id="cp" value="${escapeHtml(c.department || '')}" maxlength="120"></div>
      <div><label for="cl">Level</label><select id="cl">${['100', '200', '300', '400', '500', 'PG'].map((l) => `<option ${c.level === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div><label for="cs">Semester</label><select id="cs">${['', '1st', '2nd'].map((l) => `<option ${c.semester === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    </div>
    <div class="btn-row" style="justify-content:flex-end;margin-top:14px">
      <button type="button" class="btn ghost" data-x="cancel">Cancel</button>
      <button type="submit" class="btn">${c.id ? 'Save changes' : 'Create course'}</button>
    </div>
  </form>`;
}

export default async function (root) {
  root.innerHTML = `<section>${spinner('Loading courses…')}</section>`;
  const load = async () => {
    const [{ courses: mine }, { courses: catalog }] = await Promise.all([api('/api/courses?scope=mine'), api('/api/courses?scope=catalog')]);
    root.innerHTML = `
    <section>
      <div class="row between wrap">
        <div><h1>Course Library</h1><p class="muted small">${mine.length} in my library · ${catalog.length} in the public catalogue</p></div>
        <div class="btn-row">
          <button class="btn" id="addBtn">＋ Add course</button>
        </div>
      </div>
      <input id="q" placeholder="Search my courses by code, title or department…" style="margin:10px 0" aria-label="Search courses">
      <div id="mineList" class="grid"></div>
      <hr class="sep">
      <h2>Public catalogue</h2>
      <p class="muted small">Courses published by administrators. Tap to add them to your library.</p>
      <div id="catalogList" class="grid"></div>
    </section>`;
    const courseCard = (c, mineCard) => `
      <div class="card">
        <div class="row between wrap">
          <div style="min-width:200px">
            <strong style="font-size:1.02rem">${escapeHtml(c.code)}</strong> <span class="tag info">${escapeHtml(c.level || '—')} lvl</span> ${c.visibility === 'public' && mineCard ? '<span class="tag ok">public</span>' : ''}
            <div class="muted small">${escapeHtml(c.title)}</div>
          </div>
          <div class="row" style="gap:6px">
            <span class="tag">📄 ${c.material_count}</span><span class="tag">❓ ${c.question_count}</span><span class="tag">📝 ${c.exams_available ?? ''}</span>
          </div>
        </div>
        <div class="btn-row" style="margin-top:10px">
          <a class="btn sm ghost" href="/courses/${c.id}">Open</a>
          ${mineCard ? `<a class="btn sm ghost" href="/generate?course=${c.id}">Generate</a><a class="btn sm ghost" href="/cbt?course=${c.id}">Start CBT</a>
          <button class="btn sm ghost" data-edit="${c.id}">Edit</button><button class="btn sm danger" data-del="${c.id}">Delete</button>`
      : `<button class="btn sm" data-add="${c.id}">＋ Add to my library</button>`}
        </div>
      </div>`;
    const renderList = (listEl, list, mineCard) => {
      listEl.innerHTML = list.length ? `<div class="grid">${list.map((c) => courseCard(c, mineCard)).join('')}</div>` : emptyState('📚', mineCard ? 'No courses in your library yet' : 'Catalogue is empty', mineCard ? 'Create a private course or add one from the public catalogue.' : 'Administrators can publish courses to the catalogue.');
    };
    renderList($('#mineList', root), mine, true);
    renderList($('#catalogList', root), catalog, false);
    $('#q', root).addEventListener('input', (e) => {
      const v = e.target.value.toLowerCase();
      renderList($('#mineList', root), mine.filter((c) => `${c.code} ${c.title} ${c.department}`.toLowerCase().includes(v)), true);
      renderList($('#catalogList', root), catalog.filter((c) => `${c.code} ${c.title} ${c.department}`.toLowerCase().includes(v)), false);
    });
    $('#addBtn', root).onclick = () => {
      openModal(`<div class="card pad"><h3>New course</h3>${courseForm()}</div>`);
      $('#courseForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const out = await api('/api/courses', { method: 'POST', body: { code: $('#cc').value, title: $('#ct').value, description: $('#cd').value, faculty: $('#cf').value, department: $('#cp').value, level: $('#cl').value, semester: $('#cs').value } });
          closeModal(); toast('Course created', 'ok'); load();
        } catch (err) { toast(err.message, 'err'); }
      });
      $('#courseForm [data-x="cancel"]').onclick = closeModal;
    };
    root.addEventListener('click', async (e) => {
      const edit = e.target.closest('[data-edit]');
      const del = e.target.closest('[data-del]');
      const add = e.target.closest('[data-add]');
      if (edit) {
        const c = mine.find((x) => x.id === edit.dataset.edit);
        openModal(`<div class="card pad"><h3>Edit ${escapeHtml(c.code)}</h3>${courseForm(c)}</div>`);
        $('#courseForm').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          try {
            await api(`/api/courses/${c.id}`, { method: 'PUT', body: { code: $('#cc').value, title: $('#ct').value, description: $('#cd').value, faculty: $('#cf').value, department: $('#cp').value, level: $('#cl').value, semester: $('#cs').value } });
            closeModal(); toast('Course updated', 'ok'); load();
          } catch (err) { toast(err.message, 'err'); }
        });
        $('#courseForm [data-x="cancel"]').onclick = closeModal;
      }
      if (del) {
        const c = mine.find((x) => x.id === del.dataset.del);
        if (await confirmDialog({ title: `Delete ${c.code}?`, body: 'This removes the course, its uploaded materials, banks and exam links for you. This cannot be undone.', okLabel: 'Delete', danger: true })) {
          try { await api(`/api/courses/${c.id}`, { method: 'DELETE' }); toast('Course deleted', 'ok'); load(); } catch (err) { toast(err.message, 'err'); }
        }
      }
      if (add) {
        try { await api(`/api/courses/${add.dataset.add}/enroll`, { method: 'POST', body: {} }); toast('Added to your library', 'ok'); load(); } catch (err) { toast(err.message, 'err'); }
      }
    });
  };
  load().catch((e) => { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Could not load courses', e.message)}</div></section>`; });
}
