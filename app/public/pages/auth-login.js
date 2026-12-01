import { api, toast, escapeHtml } from '../app.js';

export default async function (root) {
  const next = new URLSearchParams(location.search).get('next') || '/dashboard';
  root.innerHTML = `
  <section style="max-width:440px">
    <div class="card pad">
      <h1>Welcome back</h1>
      <p class="muted small">Sign in to continue your preparation.</p>
      <form id="f">
        <label for="email">Email address</label>
        <input id="email" name="email" type="email" autocomplete="email" required>
        <label for="pw">Password</label>
        <input id="pw" name="password" type="password" autocomplete="current-password" required>
        <div class="row between" style="margin-top:8px">
          <a class="small" href="/forgot">Forgot password?</a>
        </div>
        <button class="btn block" style="margin-top:14px" type="submit">Sign in</button>
      </form>
      <p class="small muted" style="margin-top:14px">New here? <a href="/register">Create an account</a></p>
    </div>
  </section>`;
  $('#f', root).addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#f button', root); btn.disabled = true; btn.textContent = 'Signing in…';
    try {
      const fd = new FormData(e.target);
      await api('/api/auth/login', { method: 'POST', body: { email: fd.get('email'), password: fd.get('password') } });
      location.href = next;
    } catch (err) {
      toast(err.message, 'err');
      btn.disabled = false; btn.textContent = 'Sign in';
    }
  });
}
