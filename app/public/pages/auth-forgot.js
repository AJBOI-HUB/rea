import { api, toast } from '../app.js';

export default async function (root) {
  root.innerHTML = `
  <section style="max-width:440px">
    <div class="card pad">
      <h1>Forgot password</h1>
      <p class="muted small">Enter your account email. If email delivery is configured you will receive a reset link; otherwise an administrator will hand you a one-hour link from the dashboard.</p>
      <form id="f">
        <label for="email">Email address</label>
        <input id="email" type="email" required autocomplete="email">
        <button class="btn block" style="margin-top:14px" type="submit">Request reset link</button>
      </form>
      <p class="small muted" style="margin-top:14px"><a href="/login">Back to sign in</a></p>
    </div>
  </section>`;
  $('#f', root).addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const out = await api('/api/auth/forgot', { method: 'POST', body: { email: $('#email', root).value } });
      toast(out.message, 'ok');
    } catch (err) { toast(err.message, 'err'); }
  });
}
