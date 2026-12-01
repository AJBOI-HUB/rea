import { api, toast, escapeHtml, spinner, emptyState, confirmDialog, fmtDate } from '../app.js';

export default async function (root) {
  root.innerHTML = `<section>${spinner('Loading admin dashboard…')}</section>`;
  let stats, users, courses, materials, reports, settings, health, backups;
  const loadAll = async () => {
    [stats, users, courses, materials, reports, settings, health, backups] = await Promise.all([
      api('/api/admin/stats'), api('/api/admin/users'), api('/api/admin/courses'), api('/api/admin/materials'),
      api('/api/admin/reports'), api('/api/admin/settings'), api('/api/admin/health'), api('/api/admin/backups'),
    ]);
  };
  try { await loadAll(); }
  catch (e) { root.innerHTML = `<section><div class="card pad">${emptyState('🔒', 'Admin access required', e.message)}</div></section>`; return; }
  const s = stats.stats;
  root.innerHTML = `
  <section>
    <h1>Admin Dashboard</h1>
    <p class="muted small">Platform health: DB ${health.db} · uptime ${Math.round(health.uptime_sec / 60)} min · ${health.memory_mb} MB RSS · Node ${health.node} · AI ${settings.settings.ai_enabled ? `<span class="tag ok">enabled (${settings.settings.ai_model})</span>` : '<span class="tag warn">not configured</span>'} · email ${settings.settings.email_delivery ? '<span class="tag ok">configured</span>' : '<span class="tag warn">not configured</span>'}</p>
    <div class="stat-row" style="margin:12px 0">
      ${[[s.users, 'Users'], [s.active, 'Active users'], [s.courses, 'Courses'], [s.materials, 'Materials'],
        [s.failed, 'Failed processing'], [s.questions, 'Active questions'], [s.exams, 'Exams completed'], [s.reports, 'Open reports']]
        .map(([v, k]) => `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div></div>`).join('')}
    </div>
    <div class="btn-row" style="margin-bottom:12px">
      <button class="btn ghost sm" id="backupBtn">💾 Backup database now</button>
      <button class="btn ghost sm" id="announceBtn">📣 New announcement</button>
    </div>
    <p class="muted small">Backups (${backups.backups.length}): ${backups.backups.slice(0, 5).map((b) => escapeHtml(b)).join(', ') || 'none yet'}</p>
    <div class="grid c2">
      <div class="card">
        <h2>Users</h2>
        <input id="uq" placeholder="Search users…" aria-label="Search users">
        <div class="table-wrap" id="userTable"></div>
      </div>
      <div class="card">
        <h2>Open reports</h2>
        ${reports.reports.length ? reports.reports.filter((r) => r.status === 'open').slice(0, 10).map((r) => `
          <div class="list-item"><div style="flex:1"><strong class="small">${escapeHtml(r.reason?.slice(0, 80))}</strong>
          <div class="muted small">Q: ${escapeHtml(r.question_text?.slice(0, 90) || '')} · by ${escapeHtml(r.email || '')} · ${fmtDate(r.created_at)}</div></div>
          <button class="btn sm ghost" data-rep="${r.id}" data-act="disable_question">Disable Q</button>
          <button class="btn sm ghost" data-rep="${r.id}" data-act="dismiss">Dismiss</button></div>`).join('') || '<p class="muted small">No open reports 🎉</p>'
        : '<p class="muted small">No reports at all.</p>'}
        <hr class="sep">
        <h2>Processing failures</h2>
        ${materials.materials.filter((m) => m.status === 'failed').slice(0, 8).map((m) => `
          <div class="list-item"><div style="flex:1"><strong class="small">${escapeHtml(m.filename)}</strong>
          <div class="small" style="color:var(--bad)">${escapeHtml(m.error || '')}</div>
          <div class="muted small">${escapeHtml(m.owner)} · ${escapeHtml(m.code || '')} · ${fmtDate(m.uploaded_at)}</div></div></div>`).join('') || '<p class="muted small">No failed documents.</p>'}
        <hr class="sep">
        <h2>AI usage</h2>
        <table class="table">${stats.ai_usage.map((a) => `<tr><td>${escapeHtml(a.feature)}</td><td>${a.calls} calls</td><td class="muted small">${a.pt || 0}p/${a.ct || 0}c tokens · ${a.fails || 0} fails</td></tr>`).join('') || '<tr><td class="muted">No AI calls logged yet.</td></tr>'}</table>
        <hr class="sep">
        <h2>Recent audit log</h2>
        <div class="small muted" style="max-height:180px;overflow:auto">${stats.recent_audit.map((a) => `<div>${fmtDate(a.created_at)} — <strong>${escapeHtml(a.action)}</strong> ${escapeHtml(a.detail || '')}</div>`).join('')}</div>
      </div>
    </div>
    <div class="card" style="margin-top:12px">
      <h2>Public course catalogue</h2>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Code</th><th>Title</th><th>Owner</th><th>Questions</th><th></th></tr></thead>
        <tbody>${courses.courses.map((c) => `
          <tr><td>${escapeHtml(c.code)} ${c.visibility === 'public' ? '<span class="tag ok">public</span>' : '<span class="tag">private</span>'}</td>
          <td>${escapeHtml(c.title)}</td><td class="muted small">${escapeHtml(c.owner_email || 'catalogue')}</td><td>${c.question_count}</td>
          <td class="btn-row">
            <button class="btn sm ${c.visibility === 'public' ? 'ghost' : ''}" data-pub="${c.id}" data-v="${c.visibility === 'public' ? '0' : '1'}">${c.visibility === 'public' ? 'Unpublish' : 'Publish'}</button>
            ${c.visibility === 'private' ? '<button class="btn sm ghost" data-verify="1" data-bank-course="' + c.id + '">Verify banks</button>' : ''}
          </td></tr>`).join('')}</tbody>
      </table></div>
      <p class="hint">Verify banks: marks question banks of a private course as verified past questions after a moderator checks them.</p>
    </div>
  </section>`;
  const renderUsers = (list) => {
    $('#userTable', root).innerHTML = `<table class="table">
      <thead><tr><th>Email</th><th>Name</th><th>Role</th><th>Status</th><th>Plan</th><th>Exams</th><th></th></tr></thead>
      <tbody>${list.map((u) => `
        <tr>
          <td class="small">${escapeHtml(u.email)}${u.email_verified ? '' : ' <span class="tag warn">unverified</span>'}</td>
          <td class="small">${escapeHtml(u.full_name || '')}</td>
          <td><select data-role="${u.id}" style="padding:.2rem;font-size:.75rem">${['student', 'moderator', 'admin', 'superadmin'].map((r) => `<option ${u.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></td>
          <td><span class="tag ${u.status === 'active' ? 'ok' : 'bad'}">${u.status}</span></td>
          <td><select data-plan="${u.id}" style="padding:.2rem;font-size:.75rem"><option ${u.plan === 'free' ? 'selected' : ''}>free</option><option ${u.plan === 'premium' ? 'selected' : ''}>premium</option></select></td>
          <td>${u.exams}</td>
          <td class="btn-row">
            <button class="btn sm ${u.status === 'active' ? 'danger' : 'ok'}" data-suspend="${u.id}" data-v="${u.status === 'active' ? 'suspended' : 'active'}">${u.status === 'active' ? 'Suspend' : 'Reactivate'}</button>
            <button class="btn sm ghost" data-credits="${u.id}" data-c="${u.ai_credits}">AI credits: ${u.ai_credits}</button>
          </td>
        </tr>`).join('')}</tbody>
    </table>`;
  };
  renderUsers(users.users);
  $('#uq', root).addEventListener('input', (e) => {
    const v = e.target.value.toLowerCase();
    renderUsers(users.users.filter((u) => `${u.email} ${u.full_name}`.toLowerCase().includes(v)));
  });
  const updateUser = async (id, body) => { try { await api(`/api/admin/users/${id}`, { method: 'PUT', body }); toast('User updated', 'ok'); await loadAll(); renderUsers(users.users); } catch (e) { toast(e.message, 'err'); } };
  root.addEventListener('change', async (e) => {
    const role = e.target.closest('[data-role]');
    if (role) updateUser(role.dataset.role, { role: role.value });
    const plan = e.target.closest('[data-plan]');
    if (plan) updateUser(plan.dataset.plan, { plan: plan.value });
  });
  root.addEventListener('click', async (e) => {
    const sus = e.target.closest('[data-suspend]');
    if (sus && await confirmDialog({ title: `${sus.dataset.v === 'suspended' ? 'Suspend' : 'Reactivate'} user?`, body: sus.dataset.v === 'suspended' ? 'All their sessions will be terminated immediately.' : '', okLabel: 'Confirm', danger: sus.dataset.v === 'suspended' })) updateUser(sus.dataset.suspend, { status: sus.dataset.v });
    const cr = e.target.closest('[data-credits]');
    if (cr) { const n = prompt(`Set AI credits for this user (current ${cr.dataset.c}):`, cr.dataset.c); if (n !== null) { try { await api(`/api/admin/users/${cr.dataset.credits}/credits`, { method: 'POST', body: { credits: Number(n) } }); toast('Credits updated', 'ok'); } catch (err) { toast(err.message, 'err'); } } }
    const pub = e.target.closest('[data-pub]');
    if (pub) { try { await api(`/api/admin/courses/${pub.dataset.pub}/publish`, { method: 'POST', body: { publish: pub.dataset.v === '1' } }); toast('Catalogue updated', 'ok'); location.reload(); } catch (err) { toast(err.message, 'err'); } }
    const rep = e.target.closest('[data-rep]');
    if (rep) { try { await api(`/api/admin/reports/${rep.dataset.rep}`, { method: 'POST', body: { action: rep.dataset.act } }); toast('Report handled', 'ok'); location.reload(); } catch (err) { toast(err.message, 'err'); } }
    if (e.target.closest('#backupBtn')) { try { const out = await api('/api/admin/backup', { method: 'POST', body: {} }); toast(`Backup created: ${out.file}`, 'ok'); } catch (err) { toast(err.message, 'err'); } }
    if (e.target.closest('#announceBtn')) {
      const title = prompt('Announcement title:');
      if (!title) return;
      const body = prompt('Announcement body:') || '';
      try { await api('/api/admin/announcements', { method: 'POST', body: { title, body } }); toast('Announcement published', 'ok'); } catch (err) { toast(err.message, 'err'); }
    }
  });
}
