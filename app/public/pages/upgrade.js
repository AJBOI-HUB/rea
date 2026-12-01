import { api, escapeHtml, toast, emptyState } from '../app.js';

export default async function (root) {
  let me;
  try { ({ user: me } = await api('/api/me')); } catch { me = { plan: 'free' }; }
  root.innerHTML = `
  <section style="max-width:720px">
    <h1>Plans & Upgrade</h1>
    <p class="muted small">Basic CBT practice is and stays free. Premium raises AI limits when a payment provider is configured.</p>
    <div class="grid c2" style="margin-top:14px">
      <div class="card ${me.plan === 'free' ? '' : 'hidden'}">
        <h2>Free student</h2>
        <p class="muted small">Everything you need to practise.</p>
        <ul class="small muted" style="padding-left:18px">
          <li>Unlimited local CBT practice from generated banks</li>
          <li>12 AI generations / hour, 60 starter credits</li>
          <li>PDF/DOCX/TXT processing (25 MB per file)</li>
          <li>Flashcards, mistake bank, planner, analytics</li>
          <li>20 tutor messages / hour</li>
        </ul>
        <p class="tag ok" style="margin-top:10px">Current plan</p>
      </div>
      <div class="card ${me.plan === 'premium' ? '' : 'hidden'}">
        <h2>Premium student</h2>
        <p class="muted small">For heavy exam season use.</p>
        <ul class="small muted" style="padding-left:18px">
          <li>60 AI generations / hour</li>
          <li>60 tutor messages / hour</li>
          <li>Priority AI capacity & higher limits</li>
        </ul>
        <div class="notice" style="margin-top:10px">Payments are not yet live: no payment gateway is configured, so plan changes are currently made by administrators. This platform does not simulate fake transactions.</div>
        ${me.plan === 'premium' ? '<p class="tag ok" style="margin-top:10px">Current plan</p>' : ''}
      </div>
    </div>
    <div class="notice blue">Admin note: premium is toggled per-user in the Admin dashboard → Users. Integrate a real payment provider (e.g. Paystack/Flutterwave) via webhooks before charging students.</div>
  </section>`;
}
