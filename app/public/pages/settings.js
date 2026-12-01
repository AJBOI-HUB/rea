import { api, toast, confirmDialog, escapeHtml, spinner, emptyState, fmtDate } from '../app.js';

export default async function (root) {
  root.innerHTML = `<section>${spinner()}</section>`;
  let user;
  try { ({ user } = await api('/api/me')); }
  catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('⚠️', 'Load error', e.message)}</div></section>`; return; }
  root.innerHTML = `
  <section style="max-width:760px">
    <h1>Settings</h1>
    <div class="grid c2" style="margin-top:12px">
      <div class="card">
        <h2>Profile</h2>
        <div class="row" style="margin:8px 0">
          <div class="avatar-btn" style="width:64px;height:64px;font-size:1.6rem">${user.avatar ? `<img src="${user.avatar}" alt="avatar">` : escapeHtml((user.full_name || 'U')[0].toUpperCase())}</div>
          <input id="avatarFile" type="file" accept="image/png,image/jpeg,image/webp" style="max-width:220px;padding:.35rem">
        </div>
        <form id="pfForm">
          <label for="fn">Full name</label><input id="fn" value="${escapeHtml(user.full_name)}" maxlength="120">
          <div class="grid c2" style="gap:0 12px">
            <div><label for="mn">Student ID / matric no. (optional)</label><input id="mn" value="${escapeHtml(user.matric_no)}"></div>
            <div><label for="sc">Study centre (optional)</label><input id="sc" value="${escapeHtml(user.study_centre)}"></div>
            <div><label for="fc">Faculty</label><input id="fc" value="${escapeHtml(user.faculty)}"></div>
            <div><label for="dp">Department</label><input id="dp" value="${escapeHtml(user.department)}"></div>
            <div><label for="pg">Programme</label><input id="pg" value="${escapeHtml(user.programme)}"></div>
            <div><label for="lv">Level</label><select id="lv">${['', '100', '200', '300', '400', '500', 'PG'].map((l) => `<option ${user.level === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
            <div><label for="ts">Target score (%)</label><input id="ts" type="number" min="0" max="100" value="${user.target_score}"></div>
            <div><label for="dt">Daily study target (min)</label><input id="dt" type="number" min="5" max="720" value="${user.daily_target_min}"></div>
          </div>
          <button class="btn" style="margin-top:12px" type="submit">Save profile</button>
        </form>
        <p class="muted small" style="margin-top:8px">Email: ${escapeHtml(user.email)} ${user.email_verified ? '<span class="tag ok">verified</span>' : '<span class="tag warn">unverified</span>'}</p>
      </div>
      <div>
        <div class="card" style="margin-bottom:12px">
          <h2>Appearance & accessibility</h2>
          <label for="scale">Text size</label>
          <select id="scale">${['small', 'normal', 'large', 'xlarge'].map((s) => `<option value="${s}" ${user.text_scale === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
          <div class="checkline" style="margin-top:10px"><input type="checkbox" id="hc" ${user.high_contrast ? 'checked' : ''}><label for="hc" style="margin:0">High contrast mode</label></div>
        </div>
        <div class="card" style="margin-bottom:12px">
          <h2>Change password</h2>
          <form id="pwForm">
            <label for="cp">Current password</label><input id="cp" type="password" autocomplete="current-password" required>
            <label for="np">New password</label><input id="np" type="password" minlength="8" autocomplete="new-password" required>
            <button class="btn" style="margin-top:10px" type="submit">Update password</button>
          </form>
        </div>
        <div class="card" style="margin-bottom:12px">
          <h2>Active sessions</h2>
          <div id="sessList" class="small">Loading…</div>
        </div>
        <div class="card">
          <h2>Danger zone</h2>
          <p class="muted small">Deleting your account permanently removes your profile, courses, uploads, results, flashcards and history.</p>
          <button class="btn danger" id="delBtn">Delete my account</button>
        </div>
      </div>
    </div>
  </section>`;
  const applyLook = (scale, hc) => {
    document.body.classList.remove('ts-small', 'ts-large', 'ts-xlarge', 'hc');
    if (scale !== 'normal') document.body.classList.add(`ts-${scale}`);
    if (hc) document.body.classList.add('hc');
  };
  $('#pfForm', root).addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/profile', { method: 'PUT', body: { full_name: $('#fn').value, matric_no: $('#mn').value, study_centre: $('#sc').value, faculty: $('#fc').value, department: $('#dp').value, programme: $('#pg').value, level: $('#lv').value, target_score: Number($('#ts').value), daily_target_min: Number($('#dt').value), text_scale: $('#scale').value, high_contrast: $('#hc').checked } });
      toast('Profile saved', 'ok');
    } catch (err) { toast(err.message, 'err'); }
  });
  $('#scale', root).addEventListener('change', () => applyLook($('#scale').value, $('#hc').checked));
  $('#hc', root).addEventListener('change', async () => {
    applyLook($('#scale').value, $('#hc').checked);
    try { await api('/api/profile', { method: 'PUT', body: { text_scale: $('#scale').value, high_contrast: $('#hc').checked } }); } catch { /* saved with profile too */ }
  });
  $('#avatarFile', root).addEventListener('change', async () => {
    const f = $('#avatarFile').files[0];
    if (!f) return;
    const fd = new FormData();
    fd.append('file', f, f.name);
    try { await api('/api/profile/avatar', { method: 'POST', formData: fd }); toast('Avatar updated', 'ok'); setTimeout(() => location.reload(), 800); } catch (err) { toast(err.message, 'err'); }
  });
  $('#pwForm', root).addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('/api/auth/change-password', { method: 'POST', body: { current_password: $('#cp').value, new_password: $('#np').value } }); toast('Password updated', 'ok'); e.target.reset(); }
    catch (err) { toast(err.message, 'err'); }
  });
  api('/api/sessions').then(({ sessions }) => {
    $('#sessList', root).innerHTML = sessions.map((s) => `
      <div class="list-item"><div style="flex:1"><strong class="small">${s.current ? 'This device' : 'Other session'}</strong>
      <div class="muted small">${escapeHtml(s.user_agent?.slice(0, 40) || '')} · ${escapeHtml(s.ip || '')} · last seen ${fmtDate(s.last_seen)}</div></div>
      ${s.current ? '' : `<button class="btn sm danger" data-revoke="${s.token}">Revoke</button>`}</div>`).join('');
    $('#sessList', root).addEventListener('click', async (e) => {
      const b = e.target.closest('[data-revoke]');
      if (b) { try { await api(`/api/sessions/${encodeURIComponent(b.dataset.revoke)}`, { method: 'DELETE' }); toast('Session revoked', 'ok'); } catch (err) { toast(err.message, 'err'); } }
    });
  }).catch(() => { $('#sessList', root).textContent = 'Could not load sessions.'; });
  $('#delBtn', root).addEventListener('click', async () => {
    const pw = prompt('Confirm your password to permanently delete your account:');
    if (!pw) return;
    if (!(await confirmDialog({ title: 'Final confirmation', body: 'This <strong>cannot be undone</strong>. All your academic records will be erased.', okLabel: 'Delete forever', danger: true }))) return;
    try { await api('/api/account', { method: 'DELETE', body: { password: pw } }); alert('Account deleted. Goodbye.'); location.href = '/'; }
    catch (err) { toast(err.message, 'err'); }
  });
}
