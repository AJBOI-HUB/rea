import { api, toast } from '../app.js';

export default async function (root) {
  const token = new URLSearchParams(location.search).get('token') || '';
  root.innerHTML = `
  <section style="max-width:440px">
    <div class="card pad">
      <h1>Set a new password</h1>
      ${token ? '' : '<div class="notice">This page needs a valid reset token. Use the “Forgot password” flow first.</div>'}
      <form id="f">
        <label for="pw">New password</label>
        <input id="pw" type="password" minlength="8" required autocomplete="new-password">
        <label for="pw2">Repeat new password</label>
        <input id="pw2" type="password" minlength="8" required autocomplete="new-password">
        <button class="btn block" style="margin-top:14px" type="submit" ${token ? '' : 'disabled'}>Update password</button>
      </form>
    </div>
  </section>`;
  $('#f', root).addEventListener('submit', async (e) => {
    e.preventDefault();
    if ($('#pw').value !== $('#pw2').value) return toast('Passwords do not match.', 'err');
    try {
      const out = await api('/api/auth/reset', { method: 'POST', body: { token, password: $('#pw').value } });
      toast(out.message, 'ok');
      setTimeout(() => { location.href = '/login'; }, 1200);
    } catch (err) { toast(err.message, 'err'); }
  });
}
