import { api, toast } from '../app.js';

export default async function (root) {
  const token = new URLSearchParams(location.search).get('token') || '';
  root.innerHTML = `<section style="max-width:440px"><div class="card pad"><h1>Email verification</h1><div id="box"><span class="spinner"></span> <span class="muted">Verifying…</span></div></div></section>`;
  if (!token) { $('#box', root).innerHTML = '<div class="notice">No verification token found in this link.</div>'; return; }
  try {
    const out = await api('/api/auth/verify', { method: 'POST', body: { token } });
    $('#box', root).innerHTML = `<div class="notice blue">✅ ${out.message}</div><a class="btn" href="/dashboard">Go to dashboard</a>`;
    toast('Email verified', 'ok');
  } catch (err) {
    $('#box', root).innerHTML = `<div class="notice">${err.message}</div><a class="btn ghost" href="/dashboard">Go to dashboard</a>`;
  }
}
