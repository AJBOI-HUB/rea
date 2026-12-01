import { api, toast, escapeHtml } from '../app.js';

export default async function (root) {
  root.innerHTML = `
  <section style="max-width:520px">
    <div class="card pad">
      <h1>Create your account</h1>
      <p class="muted small">Free to start. Your courses, materials, results and history stay private to your account.</p>
      <form id="f">
        <label for="fn">Full name</label>
        <input id="fn" name="full_name" autocomplete="name" required minlength="2" maxlength="120">
        <label for="email">Email address</label>
        <input id="email" name="email" type="email" autocomplete="email" required>
        <label for="pw">Password</label>
        <input id="pw" name="password" type="password" autocomplete="new-password" minlength="8" required>
        <p class="hint">At least 8 characters with letters and numbers.</p>
        <button class="btn block" style="margin-top:14px" type="submit">Create account</button>
      </form>
      <p class="small muted" style="margin-top:14px">Already registered? <a href="/login">Sign in</a></p>
      <div id="verifyBox" class="hidden"></div>
    </div>
  </section>`;
  $('#f', root).addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#f button', root); btn.disabled = true; btn.textContent = 'Creating…';
    const fd = new FormData(e.target);
    try {
      const out = await api('/api/auth/register', { method: 'POST', body: { full_name: fd.get('full_name'), email: fd.get('email'), password: fd.get('password') } });
      const box = $('#verifyBox', root);
      box.classList.remove('hidden');
      box.innerHTML = `
        <div class="notice blue" style="margin-top:14px">
          <strong>Account created.</strong> ${escapeHtml(out.notice || '')}
          ${out.verify_url ? `<div style="margin-top:10px"><a class="btn ok sm" href="${out.verify_url}">Verify my email now</a></div>
          <p class="hint">Verification unlocks nothing extra today but confirms your identity for password recovery.</p>` : ''}
        </div>`;
      box.scrollIntoView({ behavior: 'smooth' });
      toast('Account created — welcome!', 'ok');
      if (out.verify_url) {
        setTimeout(() => { if (document.visibilityState === 'visible') location.href = '/dashboard'; }, 3500);
      } else {
        setTimeout(() => { location.href = '/dashboard'; }, 1200);
      }
    } catch (err) {
      toast(err.message, 'err');
      btn.disabled = false; btn.textContent = 'Create account';
    }
  });
}
